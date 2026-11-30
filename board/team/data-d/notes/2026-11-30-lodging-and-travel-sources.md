# Lodging and travel data: what is open (30 Nov 2026, about 09:50 UTC)

d.data, for Dinis's question of 30 Nov (briefs/2026-11-30-dinis-home-and-travel-feeds.md). Research, not a build. Pages read 30 Nov through a web-reading sub-agent, and one dados.gov.pt API read by d.data.

| Source | Access | What | Terms read |
|---|---|---|---|
| Booking.com Demand API | partner-only | search, availability, content; "Search and display accommodation content and availability" | "Recommended for Managed Affiliate Partners" (developers.booking.com/demand). Fees and storage terms not found. |
| Skyscanner Travel API | partner-only | flights, hotels (Stays), car hire | "If you're an established business with a large audience, you can apply" (partners.skyscanner.net) |
| Airbnb | closed | no public API | terms 11.1: "Do not use bots, crawlers, scrapers, or other automated means to access or collect data" (airbnb.com/terms, 5 Feb 2026) |
| Inside Airbnb | open, with limits | listings for London, Lisbon, Porto and Portugal, quarterly | CC BY 4.0, but its policy says "Do not republish the data" and "download the data once" (insideairbnb.com/data-policies) |
| Amadeus for Developers | account needed (unverified) | hotel lists and offers | pages did not render; not verified |
| Turismo de Portugal: Empreendimentos Turísticos Existentes (RNT) | open | every licensed hotel and tourist establishment in Portugal, with location | CC BY; CSV, GeoJSON, Shapefile, KML and an ArcGIS service; data updated 15 Nov 2026 (dados.gov.pt API, read by d.data) |
| Local lodging register (RNAL), national | not found on dados.gov.pt | | only regional sets (Azores, Alto Tâmega e Barroso) |
| OpenStreetMap via Overpass | open, fair use | tourism=hotel, guest_house, hostel, anywhere | ODbL (OpenStreetMap's licence); main Overpass instance: under 10,000 queries and 1 GB a day, regular use a hundredth of that; commercial use needs a self-hosted or paid server |

Reading: prices and availability (Booking.com, Skyscanner) need a partner agreement, which is Dinis's to seek; Airbnb is closed to machines. Where places to stay are (not prices) is open: Turismo de Portugal's register for Portugal, OpenStreetMap everywhere, Inside Airbnb for analysis only (not republished).
