/**
 * gallery-data.js — the trips shown on the Gallery page (gallery.html).
 *
 * EDIT THIS FILE to add trips or photos. Keep the list NEWEST FIRST.
 *
 *   location     Heading shown for the trip
 *   dates        Date range, shown under the heading
 *   folder       Folder name under images/activities/ (start it with YYYY-MM;
 *                the month and year in the photo alt text come from it)
 *   photos       Number of photos. The page loads 01.jpg, 02.jpg, ... up to this number.
 *                Use 0 to show a "Photos coming soon" box.
 *   description  Optional. Shown under the dates when filled in; leave '' to hide.
 *
 * To add a photo: put the next numbered file (e.g. 06.jpg) in the trip's folder
 * and increase `photos` by one.
 */
const GALLERY_TRIPS = [
    {
        location: 'NIGSCon 2026',
        dates: 'October 28–30, 2026',
        folder: '2026-10-nigscon',
        photos: 3,
        description: 'The team presented its research at NIGSCon 2026, the 21st NIGS Research Symposium, held at the NIGS AVR. Project members gave talks, including one on the Macolod Corridor, and a poster presented the assessment of the Central and Northern Marinduque faults using integrated geophysical methods.'
    },
    {
        location: 'Saliksikhay–Saliksik Diwa RIDE Festival',
        dates: 'September 15, 2026',
        folder: '2026-09-saliksikhay',
        photos: 2,
        description: 'Project Leader Dr. Leo T. Armada presented "Geophysical Imaging of Faults for Safer Communities" and introduced the SeiScan_PH fault database and website.'
    },
    {
        location: 'Marinduque',
        dates: 'June 6–11, 2026',
        folder: '2026-06-marinduque',
        photos: 5,
        description: 'Electrical Resistivity (ER) surveys using Vertical Electrical Sounding (VES) were conducted from June 6–11, 2026 across the localities of Mogpog, Boac, and Gasan, Marinduque to characterize subsurface conditions and estimate sediment thickness. An IEC GPR Seminar-Workshop was also held on June 9, covering GPR fundamentals, equipment demonstration, basic data processing, and radargram interpretation.'
    },
    {
        location: 'Batangas',
        dates: 'March 25–30, 2026',
        folder: '2026-03-batangas',
        photos: 5,
        description: 'Geophysical surveys using Ground-Penetrating Radar (GPR) were conducted from March 25–30, 2026 across the localities of Mabini, Batangas City, Ibaan, Lobo, and San Pascual, Batangas to support the validation of previously mapped faults and assessment of their possible offshore extensions. Courtesy calls and coordination meetings with coastal LGUs and DRRMOs were also conducted.'
    },
    {
        location: 'Marinduque',
        dates: 'December 11–20, 2025',
        folder: '2025-12-marinduque',
        photos: 3,
        description: ''
    },
    {
        location: 'Marinduque',
        dates: 'June 19–29, 2025',
        folder: '2025-06-marinduque',
        photos: 0,
        description: 'Geologic field investigations were conducted in western Marinduque from June 19–29, 2025, focusing on the mapping of lithologic units and structural features. An Information, Education, and Communication (IEC) session on coastal and marine geohazards was likewise held in Boac on June 28 to enhance geohazard awareness among local stakeholders.'
    }
];
