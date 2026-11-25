"""
Gravity & magnetic survey layers — PROVISIONAL, unpublished RWG / UP NIGS field data.

The full data is not cleared for public release. It lives only in the local
PostgreSQL database (gravity_stations, magnetic_stations, anomaly_points — loaded by
scripts/import_gravmag.py) and is served at full precision only by this API, for
local use. Never copy it into the repo or Frontend/. The public site uses only the
LIMITED export made by scripts/export_gravmag_public.py (~1 km locations, relative
levels 1-5, no values) and does not call this endpoint.

Mount in main.py:
    from routers import gravmag
    app.include_router(gravmag.router)
"""
import re

from fastapi import APIRouter, HTTPException, Request, Response
from sqlalchemy import text

from database import engine

router = APIRouter(prefix="/api/gravmag", tags=["gravmag"])

STATUS = "provisional"

# The app-wide CORS setting allows any origin ("*"). So that no other website open
# in the same browser can read this unpublished data while the API is running,
# this endpoint only answers pages served from this machine (or tools with no
# Origin header, e.g. curl or the /docs page).
LOCAL_ORIGIN = re.compile(r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$")

# Field stations. simple_ba / complete_ba / final_anomaly are deliberately NOT
# returned: the field-sheet anomaly processing is under review.
FIELD_SQL = {
    "gravity field": """
        SELECT survey_area, survey_date, station_label, elevation_m,
               ST_AsGeoJSON(geom, 6)::json AS geometry
        FROM gravity_stations
        WHERE NOT is_base
        ORDER BY survey_area, survey_date, source_row
    """,
    "magnetic field": """
        SELECT survey_area, survey_date, station_label, NULL::numeric AS elevation_m,
               ST_AsGeoJSON(geom, 6)::json AS geometry
        FROM magnetic_stations
        ORDER BY survey_area, survey_date, source_row
    """,
}

# Compiled anomaly points (e.g. the Macolod Corridor compilation).
# COALESCE: most rows have no flags, and NULL NOT LIKE ... would drop them.
COMPILED_SQL = """
    SELECT survey_type, survey_area, round(value, 2) AS value,
           ST_AsGeoJSON(geom, 6)::json AS geometry
    FROM anomaly_points
    WHERE COALESCE(flags, '') NOT LIKE '%outside the study area%'
    ORDER BY survey_type, source_row
"""


def _check_local(request: Request):
    """Refuse requests made by pages from any other website."""
    origin = request.headers.get("origin")
    if origin:
        if not LOCAL_ORIGIN.match(origin):
            raise HTTPException(403, "Not available")
    elif request.headers.get("sec-fetch-site") == "cross-site":
        raise HTTPException(403, "Not available")


def _feature(geometry, **properties):
    return {"type": "Feature", "geometry": geometry,
            "properties": {**properties, "status": STATUS}}


@router.get("")
def get_gravmag(request: Request, response: Response):
    """
    One GeoJSON FeatureCollection with every point of the gravity/magnetic layers:
      - field stations (kind 'gravity field' / 'magnetic field'; gravity base stations excluded)
      - compiled anomaly points (kind 'gravity compiled' / 'magnetic compiled')
    Every feature has status 'provisional'.
    """
    _check_local(request)

    features = []
    with engine.connect() as conn:
        for kind, sql in FIELD_SQL.items():
            for r in conn.execute(text(sql)).mappings():
                features.append(_feature(
                    r["geometry"],
                    kind=kind,
                    survey_area=r["survey_area"],
                    survey_date=r["survey_date"].isoformat() if r["survey_date"] else None,
                    station_label=r["station_label"],
                    elevation_m=float(r["elevation_m"]) if r["elevation_m"] is not None else None,
                ))
        for r in conn.execute(text(COMPILED_SQL)).mappings():
            features.append(_feature(
                r["geometry"],
                kind=f'{r["survey_type"]} compiled',
                survey_area=r["survey_area"],
                value=float(r["value"]),
            ))

    # Don't let the browser keep a copy of unpublished data on disk
    response.headers["Cache-Control"] = "no-store"
    return {"type": "FeatureCollection", "features": features}
