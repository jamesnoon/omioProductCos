# UK Rail Domain Knowledge

## Market Overview

### Industry Structure
- **Network Rail** — owns and operates rail infrastructure
- **Train Operating Companies (TOCs)** — franchised operators running passenger services
- **Department for Transport (DfT)** — government department overseeing rail policy and franchises
- **Office of Rail and Road (ORR)** — independent regulator

### Key TOCs
- Granular performance data by carrier is currently lacking — improving this is a personal and team priority
- Data science capability being built to enable deeper carrier-level analysis (this Claude Code setup and HTML dashboards are part of that)

### Integration Model
| Model | Example | Notes |
|-------|---------|-------|
| Direct integration | Eurostar | Preferred — better commercial terms, strategic independence |
| Aggregator | SilverRail | Convenient but creates negotiating disadvantage; hard to exit; risk of dependency on their commercial terms |

**Strategic principle:** Prefer direct integrations to avoid single-aggregator dependency and maintain commercial leverage

## Regulatory Landscape

### Franchise System
- Politically and contractually being dismantled — more TOCs moving to DfT operation over time; eventually all will be DfT-run/owned
- However, from a practical and product perspective, the system appears largely unchanged: separate carriers, separate staff, contacts, characteristics, timetables, and branding
- **Key principle:** Continue to treat each carrier as a separate entity, not as one unified operation

### Ticketing Regulations
- Background knowledge only — not day-to-day relevant
- Regulated fares (government-controlled pricing) vs unregulated fares (operator-set) exist; useful for understanding pricing dynamics but not operationally actionable

### Data & Distribution

**RDG relationship:** Currently strained, driven by two factors:
1. **Lack of domain expertise at Omio** — the business has drifted from RDG-published standards over time. Some deviations are inconsequential, but others undermine customer experience standards that exist for good reason
2. **Global-first booking flow** — Omio's pursuit of global coverage and a universal booking flow has come at the cost of UK-specific fit, which is noticeably sub-standard. This puts Omio on the back foot with RDG

**Strategic goal:** Over the coming year, close the gap with RDG standards and reinvest in the relationship

- [Industry data feeds — TBD]
- [Distribution agreements — TBD]

## Competitive Landscape

### Direct Competitors
| Competitor | Strengths | Weaknesses | Market Position |
|------------|-----------|------------|-----------------|
| **Trainline.com** | Strong brand; excellent UK-specific product-market fit | [TBD] | Market leader |

### Omio's Position
- **Strengths:** Multi-modal, pan-European inventory; strong Uber partnership (high brand awareness channel)
- **Weaknesses:** Poor UK-specific product-market fit; very low brand awareness in UK. Both are required — fixing brand without PMF won't retain; fixing PMF without awareness won't acquire
- **Opportunities:** [TBD]
- **Threats:** [TBD]

### B2B Channel: Uber Partnership
- Uber provides high brand awareness but currently has sub-optimal product-market fit for rail
- Booking flow has too much friction — Uber are working on this
- Feature releases lack strategic branding — good incremental features are shipped silently without marketing, unlike Trainline which brands and promotes theirs

## Key Terminology

| Term | Definition |
|------|------------|
| TOC | Train Operating Company |
| NRE | National Rail Enquiries |
| ATOC | Association of Train Operating Companies (now RDG) |
| RDG | Rail Delivery Group |
| ORR | Office of Rail and Road |
| TVM | Ticket Vending Machine |
| [Term] | [Definition] |

## Market Dynamics

### Key Market Dimensions
Most important factors: **booking horizon**, **customer segment**, **routes**

### Customer Segments & Booking Patterns

| Segment | Booking Horizon | Typical Tickets | Price Dynamics |
|---------|----------------|-----------------|----------------|
| Commuters | On-the-day | Anytime tickets | Flat price regardless of booking horizon |
| Leisure | 1–4 weeks out | Multiple ticket types (Advance, Off-Peak, etc.) | Longer horizon = cheaper prices |

### Pricing
- Anytime fares are flat — no yield management; same price today or next week
- Advance/leisure fares reward early booking with lower prices
- [Further detail TBD]

## Current Industry Trends

### 1. Barcode-based Pay-As-You-Go (PAYG)
- Multiple businesses exploring digital PAYG distinct from contactless — barcode-based
- Trainline is one technology provider leaning into this space
- **Strategic view:** Future will likely be a mix of barcode ticketing (as today for long-distance, where constrained supply makes true PAYG unworkable) and PAYG for shorter distances, regional, and commuting travel
- PAYG could disrupt the current model of planning and choosing fares in advance
- **Action:** Pay close attention; work out strategic implications and how Omio should respond
- Contactless PAYG also exists but is limited to cities and suburban areas

### 2. Great British Railways (GBR) — Renationalisation
- All UK rail carriers being consolidated into a single state-owned entity
- **Competitive threat:** GBR intends to retail tickets centrally, creating a vertically integrated operator-retailer
- Active government debate on whether this provides a fair and level playing field for independent retailers
- **Risk:** Same entity running railways and selling tickets would have unfair advantage — superior knowledge of fares, pricing, demand, and system operations
### 3. AI & Rising Consumer Expectations
- Impact on rail retail still unknown, but will likely raise the bar on what consumers consider table stakes
- Expected emerging expectations: conversational interfaces, accurate geospatial data, real-time train tracking, location sharing with friends/family
- Will probably result in better products across the board — competitive differentiation through AI is uncertain but the baseline expectation of features will increase
- Net effect: the number of table-stakes features grows, raising the cost of competing

## Key Data Sources

### Internal

| Source | Type | Strengths | Limitations |
|--------|------|-----------|-------------|
| BigQuery | Data warehouse | High flexibility — can modify SQL, join datasets; primary data source | — |
| Looker dashboards | BI dashboards | Simple standard questions | Poor for data discovery, complex questions, or incorporating external datasets |

### External — UK Open Data

| Source | Data Available | Current Usage |
|--------|---------------|---------------|
| UK open rail data | Passenger loading, train performance, route performance, geospatial data, top routes | Underused — want to leverage more |
| Real Time Trains | Real-time train tracking, cancellations, delays | Personal access; opportunity to build tracking/discovery tools via Claude Code |

### Industry Feeds
- Used operationally for selling but **not currently used in product** for discovery or deep analysis
- Opportunity to bring industry feed data into product decision-making

## Insights from Trainline Experience

### Product Leadership
- Trainline taught the value of putting product first — "first amongst equals"
- However, Trainline was arguably too product-oriented and not commercially oriented enough (confirmed by recent leadership changes; new CPO is more commercially focused)
- At Omio, the opposite problem: commercial leads but lacks deep insights, complex modelling, and financial analysis capability
- **James's view:** Product, commercial, and engineering need to join forces — combined with data science — to present a robust strategic roadmap

### Product-Market Fit vs Global Coverage
- Omio's UK position is weak due to poor product-market fit
- Business often frames this as a trade-off: market-specific PMF vs global supply/coverage
- **James's view: This is a false dichotomy.** Particularly with AI, booking flows can adapt to market, geography, and customer segment while maintaining global coverage and growth. It doesn't have to be one or the other
