#!/usr/bin/env python3
"""
Build enriched carriers.json from Notion carrier registry + sample data.

Reads:  data/ptl/carriers-reference.json  (Notion cache)
Writes: apps/command-centre/data/carriers/carriers.json

Usage:
    python3 scripts/carriers/build-carriers-json.py
"""

import json
import os
import random
from datetime import datetime, timedelta

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, '..', '..'))
INPUT_PATH = os.path.join(PROJECT_ROOT, 'cache', 'ptl', 'carriers-reference.json')
OUTPUT_PATH = os.path.join(PROJECT_ROOT, 'apps', 'command-centre', 'data', 'carriers', 'carriers.json')

# ---------------------------------------------------------------------------
# Sample enrichment data for each UK carrier
# ---------------------------------------------------------------------------

# Carriers that get daily data (top 10 by volume)
TOP_CARRIERS_WITH_DAILY = {
    'LNER', 'Great Western Railway', 'Avanti West Coast', 'Southestern',
    'Northern', 'Cross Country', 'Scotrail', 'TPE',
    'South Western Railway', 'Greater Anglia'
}

ENRICHMENT = {
    'LNER': {
        'id': 'lner',
        'alternativeName': 'London North Eastern Railway',
        'ownership': 'State',
        'sales': {
            'weekBookings': 4250, 'prevWeekBookings': 4080,
            'weekRevenue': 318750, 'prevWeekRevenue': 302940,
            'avgTicketPrice': 75.00, 'errorRate': 1.8,
        },
        'supply': {
            'routesServed': 12, 'weeklyServices': 840,
            'stationsServed': 52, 'networkMiles': 393,
            'keyRoutes': ['London–Edinburgh', 'London–Leeds', 'London–York',
                          'London–Newcastle', 'London–Doncaster'],
        },
        'competition': {
            'avgHHI': 4200, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'London–Edinburgh', 'hhi': 3400,
                 'competitors': ['LNER', 'Lumo', 'Grand Central'], 'shares': [60, 25, 15]},
                {'route': 'London–Leeds', 'hhi': 5800,
                 'competitors': ['LNER', 'Grand Central'], 'shares': [76, 24]},
                {'route': 'London–York', 'hhi': 4800,
                 'competitors': ['LNER', 'Grand Central'], 'shares': [69, 31]},
                {'route': 'London–Newcastle', 'hhi': 4100,
                 'competitors': ['LNER', 'Lumo', 'CrossCountry'], 'shares': [58, 28, 14]},
                {'route': 'London–Doncaster', 'hhi': 3900,
                 'competitors': ['LNER', 'Grand Central', 'Hull Trains'], 'shares': [55, 25, 20]},
            ],
            'competitiveRoutes': 5, 'monopolyRoutes': 7,
        },
        'inventory': {
            'classes': ['Standard', 'First Class'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Quiet Coach', 'Catering', 'Accessible'],
            'bookingMix': {'standard': 72, 'first': 28},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime', 'Season'],
        },
    },
    'Great Western Railway': {
        'id': 'gwr',
        'alternativeName': 'GWR',
        'ownership': 'Private (FirstGroup)',
        'sales': {
            'weekBookings': 3850, 'prevWeekBookings': 3720,
            'weekRevenue': 231000, 'prevWeekRevenue': 220380,
            'avgTicketPrice': 60.00, 'errorRate': 2.1,
        },
        'supply': {
            'routesServed': 18, 'weeklyServices': 1120,
            'stationsServed': 197, 'networkMiles': 1412,
            'keyRoutes': ['London–Bristol', 'London–Cardiff', 'London–Exeter',
                          'London–Plymouth', 'London–Swansea'],
        },
        'competition': {
            'avgHHI': 8200, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'London–Bristol', 'hhi': 5800,
                 'competitors': ['GWR', 'CrossCountry'], 'shares': [76, 24]},
                {'route': 'London–Cardiff', 'hhi': 10000,
                 'competitors': ['GWR'], 'shares': [100]},
                {'route': 'London–Exeter', 'hhi': 10000,
                 'competitors': ['GWR'], 'shares': [100]},
                {'route': 'London–Plymouth', 'hhi': 10000,
                 'competitors': ['GWR'], 'shares': [100]},
            ],
            'competitiveRoutes': 1, 'monopolyRoutes': 17,
        },
        'inventory': {
            'classes': ['Standard', 'First Class'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Quiet Coach', 'Catering', 'Accessible', 'Bike Storage'],
            'bookingMix': {'standard': 78, 'first': 22},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime', 'Season'],
        },
    },
    'Avanti West Coast': {
        'id': 'avanti',
        'alternativeName': 'Avanti',
        'ownership': 'Private (FirstGroup/Trenitalia)',
        'sales': {
            'weekBookings': 3200, 'prevWeekBookings': 3050,
            'weekRevenue': 256000, 'prevWeekRevenue': 240950,
            'avgTicketPrice': 80.00, 'errorRate': 3.2,
        },
        'supply': {
            'routesServed': 10, 'weeklyServices': 700,
            'stationsServed': 62, 'networkMiles': 590,
            'keyRoutes': ['London–Manchester', 'London–Birmingham', 'London–Liverpool',
                          'London–Glasgow', 'London–Edinburgh (via WCML)'],
        },
        'competition': {
            'avgHHI': 7500, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'London–Manchester', 'hhi': 10000,
                 'competitors': ['Avanti'], 'shares': [100]},
                {'route': 'London–Birmingham', 'hhi': 5800,
                 'competitors': ['Avanti', 'Chiltern'], 'shares': [76, 24]},
                {'route': 'London–Liverpool', 'hhi': 10000,
                 'competitors': ['Avanti'], 'shares': [100]},
                {'route': 'London–Glasgow', 'hhi': 10000,
                 'competitors': ['Avanti'], 'shares': [100]},
            ],
            'competitiveRoutes': 1, 'monopolyRoutes': 9,
        },
        'inventory': {
            'classes': ['Standard', 'Standard Premium', 'First Class'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Quiet Coach', 'Catering', 'Accessible'],
            'bookingMix': {'standard': 68, 'first': 32},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime', 'Season'],
        },
    },
    'Southestern': {
        'id': 'southeastern',
        'alternativeName': 'Southeastern',
        'ownership': 'State (DOHL)',
        'sales': {
            'weekBookings': 3500, 'prevWeekBookings': 3380,
            'weekRevenue': 122500, 'prevWeekRevenue': 115940,
            'avgTicketPrice': 35.00, 'errorRate': 1.5,
        },
        'supply': {
            'routesServed': 6, 'weeklyServices': 1400,
            'stationsServed': 176, 'networkMiles': 340,
            'keyRoutes': ['London–Dover', 'London–Tunbridge Wells', 'London–Sevenoaks',
                          'London–Dartford', 'Highspeed (St Pancras–Ashford)'],
        },
        'competition': {
            'avgHHI': 10000, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'London–Dover', 'hhi': 10000,
                 'competitors': ['Southeastern'], 'shares': [100]},
                {'route': 'London–Tunbridge Wells', 'hhi': 10000,
                 'competitors': ['Southeastern'], 'shares': [100]},
            ],
            'competitiveRoutes': 0, 'monopolyRoutes': 6,
        },
        'inventory': {
            'classes': ['Standard', 'First Class (Highspeed only)'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Accessible'],
            'bookingMix': {'standard': 94, 'first': 6},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime', 'Season'],
        },
    },
    'Cross Country': {
        'id': 'crosscountry',
        'alternativeName': 'CrossCountry',
        'ownership': 'Private (Arriva/DB)',
        'sales': {
            'weekBookings': 2800, 'prevWeekBookings': 2650,
            'weekRevenue': 154000, 'prevWeekRevenue': 143100,
            'avgTicketPrice': 55.00, 'errorRate': 2.5,
        },
        'supply': {
            'routesServed': 8, 'weeklyServices': 560,
            'stationsServed': 118, 'networkMiles': 1520,
            'keyRoutes': ['Edinburgh–Plymouth', 'Manchester–Bournemouth',
                          'Birmingham–Edinburgh', 'Cardiff–Nottingham',
                          'Aberdeen–Penzance'],
        },
        'competition': {
            'avgHHI': 6800, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'Birmingham–Edinburgh', 'hhi': 10000,
                 'competitors': ['CrossCountry'], 'shares': [100]},
                {'route': 'Manchester–Bournemouth', 'hhi': 10000,
                 'competitors': ['CrossCountry'], 'shares': [100]},
                {'route': 'Bristol–Birmingham', 'hhi': 5800,
                 'competitors': ['CrossCountry', 'GWR'], 'shares': [76, 24]},
                {'route': 'London–Sheffield', 'hhi': 5200,
                 'competitors': ['CrossCountry', 'EMR'], 'shares': [42, 58]},
            ],
            'competitiveRoutes': 2, 'monopolyRoutes': 6,
        },
        'inventory': {
            'classes': ['Standard', 'First Class'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Quiet Coach', 'Accessible'],
            'bookingMix': {'standard': 80, 'first': 20},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime'],
        },
    },
    'Northern': {
        'id': 'northern',
        'alternativeName': 'Northern Trains',
        'ownership': 'State (DOHL)',
        'sales': {
            'weekBookings': 2600, 'prevWeekBookings': 2510,
            'weekRevenue': 78000, 'prevWeekRevenue': 74550,
            'avgTicketPrice': 30.00, 'errorRate': 2.8,
        },
        'supply': {
            'routesServed': 24, 'weeklyServices': 2100,
            'stationsServed': 470, 'networkMiles': 1100,
            'keyRoutes': ['Manchester–Leeds', 'Leeds–Sheffield', 'Manchester–Liverpool',
                          'Leeds–Bradford', 'Manchester–Blackpool'],
        },
        'competition': {
            'avgHHI': 8500, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'Manchester–Leeds', 'hhi': 5000,
                 'competitors': ['Northern', 'TPE'], 'shares': [50, 50]},
                {'route': 'Leeds–Sheffield', 'hhi': 10000,
                 'competitors': ['Northern'], 'shares': [100]},
                {'route': 'Manchester–Blackpool', 'hhi': 10000,
                 'competitors': ['Northern'], 'shares': [100]},
            ],
            'competitiveRoutes': 1, 'monopolyRoutes': 23,
        },
        'inventory': {
            'classes': ['Standard'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Accessible'],
            'bookingMix': {'standard': 100, 'first': 0},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime', 'Season'],
        },
    },
    'Scotrail': {
        'id': 'scotrail',
        'alternativeName': 'ScotRail',
        'ownership': 'State (Scottish Government)',
        'sales': {
            'weekBookings': 2100, 'prevWeekBookings': 2020,
            'weekRevenue': 84000, 'prevWeekRevenue': 79790,
            'avgTicketPrice': 40.00, 'errorRate': 1.9,
        },
        'supply': {
            'routesServed': 20, 'weeklyServices': 1600,
            'stationsServed': 359, 'networkMiles': 1710,
            'keyRoutes': ['Edinburgh–Glasgow', 'Glasgow–Inverness',
                          'Edinburgh–Aberdeen', 'Glasgow–Dundee',
                          'Edinburgh–North Berwick'],
        },
        'competition': {
            'avgHHI': 9200, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'Edinburgh–Glasgow', 'hhi': 10000,
                 'competitors': ['ScotRail'], 'shares': [100]},
                {'route': 'Glasgow–Inverness', 'hhi': 10000,
                 'competitors': ['ScotRail'], 'shares': [100]},
                {'route': 'Edinburgh–Aberdeen', 'hhi': 5000,
                 'competitors': ['ScotRail', 'LNER'], 'shares': [50, 50]},
            ],
            'competitiveRoutes': 1, 'monopolyRoutes': 19,
        },
        'inventory': {
            'classes': ['Standard', 'First Class (limited)'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Accessible', 'Bike Storage'],
            'bookingMix': {'standard': 92, 'first': 8},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime', 'Season'],
        },
    },
    'TPE': {
        'id': 'tpe',
        'alternativeName': 'TransPennine Express',
        'ownership': 'State (DOHL)',
        'sales': {
            'weekBookings': 1800, 'prevWeekBookings': 1680,
            'weekRevenue': 81000, 'prevWeekRevenue': 74760,
            'avgTicketPrice': 45.00, 'errorRate': 3.5,
        },
        'supply': {
            'routesServed': 8, 'weeklyServices': 560,
            'stationsServed': 58, 'networkMiles': 480,
            'keyRoutes': ['Manchester–Edinburgh', 'Manchester–Leeds',
                          'Liverpool–Newcastle', 'Manchester–Hull',
                          'Manchester–Middlesbrough'],
        },
        'competition': {
            'avgHHI': 6500, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'Manchester–Edinburgh', 'hhi': 10000,
                 'competitors': ['TPE'], 'shares': [100]},
                {'route': 'Manchester–Leeds', 'hhi': 5000,
                 'competitors': ['TPE', 'Northern'], 'shares': [50, 50]},
                {'route': 'Liverpool–Newcastle', 'hhi': 10000,
                 'competitors': ['TPE'], 'shares': [100]},
                {'route': 'Manchester–Hull', 'hhi': 10000,
                 'competitors': ['TPE'], 'shares': [100]},
            ],
            'competitiveRoutes': 1, 'monopolyRoutes': 7,
        },
        'inventory': {
            'classes': ['Standard', 'First Class'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Quiet Coach', 'Accessible'],
            'bookingMix': {'standard': 82, 'first': 18},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime'],
        },
    },
    'South Western Railway': {
        'id': 'swr',
        'alternativeName': 'SWR',
        'ownership': 'Private (FirstGroup/MTR)',
        'sales': {
            'weekBookings': 2400, 'prevWeekBookings': 2310,
            'weekRevenue': 108000, 'prevWeekRevenue': 102795,
            'avgTicketPrice': 45.00, 'errorRate': 2.0,
        },
        'supply': {
            'routesServed': 10, 'weeklyServices': 1200,
            'stationsServed': 187, 'networkMiles': 620,
            'keyRoutes': ['London–Southampton', 'London–Portsmouth',
                          'London–Weymouth', 'London–Exeter (via Salisbury)',
                          'London–Windsor'],
        },
        'competition': {
            'avgHHI': 9500, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'London–Southampton', 'hhi': 10000,
                 'competitors': ['SWR'], 'shares': [100]},
                {'route': 'London–Portsmouth', 'hhi': 5000,
                 'competitors': ['SWR', 'Southern'], 'shares': [70, 30]},
            ],
            'competitiveRoutes': 1, 'monopolyRoutes': 9,
        },
        'inventory': {
            'classes': ['Standard', 'First Class'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Accessible'],
            'bookingMix': {'standard': 85, 'first': 15},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime', 'Season'],
        },
    },
    'Greater Anglia': {
        'id': 'greater-anglia',
        'alternativeName': 'GA',
        'ownership': 'Private (Abellio)',
        'sales': {
            'weekBookings': 1900, 'prevWeekBookings': 1830,
            'weekRevenue': 76000, 'prevWeekRevenue': 72420,
            'avgTicketPrice': 40.00, 'errorRate': 1.7,
        },
        'supply': {
            'routesServed': 8, 'weeklyServices': 980,
            'stationsServed': 133, 'networkMiles': 540,
            'keyRoutes': ['London–Norwich', 'London–Cambridge',
                          'London–Colchester', 'London–Ipswich',
                          'London–Southend'],
        },
        'competition': {
            'avgHHI': 9800, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'London–Norwich', 'hhi': 10000,
                 'competitors': ['Greater Anglia'], 'shares': [100]},
                {'route': 'London–Cambridge', 'hhi': 5000,
                 'competitors': ['Greater Anglia', 'Thameslink'], 'shares': [70, 30]},
            ],
            'competitiveRoutes': 1, 'monopolyRoutes': 7,
        },
        'inventory': {
            'classes': ['Standard', 'First Class'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Accessible', 'Bike Storage'],
            'bookingMix': {'standard': 88, 'first': 12},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime', 'Season'],
        },
    },
    # --- Remaining carriers (weekly aggregates only, no dailyData) ---
    'East Midlands Railway': {
        'id': 'emr',
        'alternativeName': 'EMR',
        'ownership': 'Private (Abellio)',
        'sales': {
            'weekBookings': 1600, 'prevWeekBookings': 1540,
            'weekRevenue': 80000, 'prevWeekRevenue': 76230,
            'avgTicketPrice': 50.00, 'errorRate': 2.3,
        },
        'supply': {
            'routesServed': 6, 'weeklyServices': 620,
            'stationsServed': 96, 'networkMiles': 420,
            'keyRoutes': ['London–Sheffield', 'London–Nottingham',
                          'London–Derby', 'Liverpool–Norwich'],
        },
        'competition': {
            'avgHHI': 7200, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'London–Sheffield', 'hhi': 5200,
                 'competitors': ['EMR', 'CrossCountry'], 'shares': [58, 42]},
                {'route': 'London–Nottingham', 'hhi': 10000,
                 'competitors': ['EMR'], 'shares': [100]},
            ],
            'competitiveRoutes': 1, 'monopolyRoutes': 5,
        },
        'inventory': {
            'classes': ['Standard', 'First Class'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Quiet Coach', 'Accessible'],
            'bookingMix': {'standard': 76, 'first': 24},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime', 'Season'],
        },
    },
    'Thameslink': {
        'id': 'thameslink',
        'alternativeName': 'Thameslink / GTR',
        'ownership': 'Private (Govia)',
        'sales': {
            'weekBookings': 1500, 'prevWeekBookings': 1450,
            'weekRevenue': 45000, 'prevWeekRevenue': 43500,
            'avgTicketPrice': 30.00, 'errorRate': 1.6,
        },
        'supply': {
            'routesServed': 4, 'weeklyServices': 1400,
            'stationsServed': 80, 'networkMiles': 250,
            'keyRoutes': ['Brighton–Bedford', 'London–Luton',
                          'London–Cambridge (via Thameslink)', 'London–Gatwick'],
        },
        'competition': {
            'avgHHI': 8500, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'Brighton–Bedford', 'hhi': 10000,
                 'competitors': ['Thameslink'], 'shares': [100]},
                {'route': 'London–Luton', 'hhi': 10000,
                 'competitors': ['Thameslink'], 'shares': [100]},
            ],
            'competitiveRoutes': 0, 'monopolyRoutes': 4,
        },
        'inventory': {
            'classes': ['Standard'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Accessible'],
            'bookingMix': {'standard': 100, 'first': 0},
            'fareTypes': ['Off-Peak', 'Anytime', 'Season'],
        },
    },
    'Transport for Wales': {
        'id': 'tfw',
        'alternativeName': 'TfW',
        'ownership': 'State (Welsh Government)',
        'sales': {
            'weekBookings': 1400, 'prevWeekBookings': 1350,
            'weekRevenue': 49000, 'prevWeekRevenue': 47250,
            'avgTicketPrice': 35.00, 'errorRate': 2.4,
        },
        'supply': {
            'routesServed': 12, 'weeklyServices': 780,
            'stationsServed': 247, 'networkMiles': 690,
            'keyRoutes': ['Cardiff–Swansea', 'Cardiff–Valleys',
                          'Birmingham–Aberystwyth', 'Chester–Holyhead',
                          'Heart of Wales Line'],
        },
        'competition': {
            'avgHHI': 9600, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'Cardiff–Swansea', 'hhi': 10000,
                 'competitors': ['TfW'], 'shares': [100]},
                {'route': 'Chester–Holyhead', 'hhi': 10000,
                 'competitors': ['TfW'], 'shares': [100]},
            ],
            'competitiveRoutes': 0, 'monopolyRoutes': 12,
        },
        'inventory': {
            'classes': ['Standard', 'First Class (limited)'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Accessible'],
            'bookingMix': {'standard': 95, 'first': 5},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime', 'Season'],
        },
    },
    'C2C': {
        'id': 'c2c',
        'alternativeName': 'c2c',
        'ownership': 'Private (Trenitalia)',
        'sales': {
            'weekBookings': 1200, 'prevWeekBookings': 1160,
            'weekRevenue': 30000, 'prevWeekRevenue': 28710,
            'avgTicketPrice': 25.00, 'errorRate': 1.3,
        },
        'supply': {
            'routesServed': 2, 'weeklyServices': 700,
            'stationsServed': 26, 'networkMiles': 45,
            'keyRoutes': ['London–Southend (via Tilbury)', 'London–Shoeburyness'],
        },
        'competition': {
            'avgHHI': 10000, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'London–Southend (via Tilbury)', 'hhi': 10000,
                 'competitors': ['c2c'], 'shares': [100]},
            ],
            'competitiveRoutes': 0, 'monopolyRoutes': 2,
        },
        'inventory': {
            'classes': ['Standard'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Accessible'],
            'bookingMix': {'standard': 100, 'first': 0},
            'fareTypes': ['Off-Peak', 'Anytime', 'Season'],
        },
    },
    'Chiltern Railway': {
        'id': 'chiltern',
        'alternativeName': 'Chiltern Railways',
        'ownership': 'Private (Arriva/DB)',
        'sales': {
            'weekBookings': 1100, 'prevWeekBookings': 1060,
            'weekRevenue': 44000, 'prevWeekRevenue': 42400,
            'avgTicketPrice': 40.00, 'errorRate': 1.4,
        },
        'supply': {
            'routesServed': 3, 'weeklyServices': 560,
            'stationsServed': 34, 'networkMiles': 125,
            'keyRoutes': ['London–Birmingham (via Bicester)',
                          'London–Aylesbury', 'London–Kidderminster'],
        },
        'competition': {
            'avgHHI': 7000, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'London–Birmingham (Chiltern)', 'hhi': 5800,
                 'competitors': ['Chiltern', 'Avanti'], 'shares': [24, 76]},
                {'route': 'London–Aylesbury', 'hhi': 10000,
                 'competitors': ['Chiltern'], 'shares': [100]},
            ],
            'competitiveRoutes': 1, 'monopolyRoutes': 2,
        },
        'inventory': {
            'classes': ['Standard', 'First Class (peak only)'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Accessible'],
            'bookingMix': {'standard': 90, 'first': 10},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime', 'Season'],
        },
    },
    'London Northwestern': {
        'id': 'lnr',
        'alternativeName': 'London Northwestern Railway',
        'ownership': 'Private (West Midlands Trains)',
        'sales': {
            'weekBookings': 900, 'prevWeekBookings': 870,
            'weekRevenue': 27000, 'prevWeekRevenue': 25230,
            'avgTicketPrice': 30.00, 'errorRate': 2.2,
        },
        'supply': {
            'routesServed': 4, 'weeklyServices': 620,
            'stationsServed': 68, 'networkMiles': 210,
            'keyRoutes': ['London–Birmingham (via Northampton)',
                          'London–Crewe', 'Birmingham–Liverpool'],
        },
        'competition': {
            'avgHHI': 8000, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'London–Birmingham (LNR)', 'hhi': 10000,
                 'competitors': ['LNR'], 'shares': [100]},
                {'route': 'Birmingham–Liverpool', 'hhi': 5800,
                 'competitors': ['LNR', 'Avanti'], 'shares': [24, 76]},
            ],
            'competitiveRoutes': 1, 'monopolyRoutes': 3,
        },
        'inventory': {
            'classes': ['Standard'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Accessible'],
            'bookingMix': {'standard': 100, 'first': 0},
            'fareTypes': ['Off-Peak', 'Anytime', 'Season'],
        },
    },
    'London Overground': {
        'id': 'london-overground',
        'alternativeName': 'LO',
        'ownership': 'State (TfL/Arriva)',
        'sales': {
            'weekBookings': 800, 'prevWeekBookings': 780,
            'weekRevenue': 16000, 'prevWeekRevenue': 15210,
            'avgTicketPrice': 20.00, 'errorRate': 1.2,
        },
        'supply': {
            'routesServed': 6, 'weeklyServices': 2200,
            'stationsServed': 112, 'networkMiles': 100,
            'keyRoutes': ['Highbury–Clapham Junction', 'Stratford–Richmond',
                          'Gospel Oak–Barking', 'Liverpool Street–Chingford'],
        },
        'competition': {
            'avgHHI': 10000, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'Highbury–Clapham Junction', 'hhi': 10000,
                 'competitors': ['London Overground'], 'shares': [100]},
            ],
            'competitiveRoutes': 0, 'monopolyRoutes': 6,
        },
        'inventory': {
            'classes': ['Standard'],
            'amenities': ['Accessible'],
            'bookingMix': {'standard': 100, 'first': 0},
            'fareTypes': ['Oyster/Contactless', 'Travelcard'],
        },
    },
    'West Midlands Rail': {
        'id': 'wmr',
        'alternativeName': 'West Midlands Railway',
        'ownership': 'Private (West Midlands Trains)',
        'sales': {
            'weekBookings': 800, 'prevWeekBookings': 770,
            'weekRevenue': 20000, 'prevWeekRevenue': 19250,
            'avgTicketPrice': 25.00, 'errorRate': 2.0,
        },
        'supply': {
            'routesServed': 6, 'weeklyServices': 800,
            'stationsServed': 72, 'networkMiles': 180,
            'keyRoutes': ['Birmingham–Wolverhampton', 'Birmingham–Walsall',
                          'Birmingham–Redditch', 'Cross-City Line'],
        },
        'competition': {
            'avgHHI': 10000, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'Birmingham Cross-City', 'hhi': 10000,
                 'competitors': ['WMR'], 'shares': [100]},
            ],
            'competitiveRoutes': 0, 'monopolyRoutes': 6,
        },
        'inventory': {
            'classes': ['Standard'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Accessible'],
            'bookingMix': {'standard': 100, 'first': 0},
            'fareTypes': ['Off-Peak', 'Anytime', 'Season'],
        },
    },
    'Merseyrail': {
        'id': 'merseyrail',
        'alternativeName': 'Merseyrail Electrics',
        'ownership': 'Private (Serco/Abellio)',
        'sales': {
            'weekBookings': 700, 'prevWeekBookings': 680,
            'weekRevenue': 10500, 'prevWeekRevenue': 10200,
            'avgTicketPrice': 15.00, 'errorRate': 1.0,
        },
        'supply': {
            'routesServed': 3, 'weeklyServices': 1100,
            'stationsServed': 68, 'networkMiles': 75,
            'keyRoutes': ['Wirral Line', 'Northern Line (Liverpool)',
                          'City Line (Liverpool)'],
        },
        'competition': {
            'avgHHI': 10000, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'Wirral Line', 'hhi': 10000,
                 'competitors': ['Merseyrail'], 'shares': [100]},
            ],
            'competitiveRoutes': 0, 'monopolyRoutes': 3,
        },
        'inventory': {
            'classes': ['Standard'],
            'amenities': ['Accessible'],
            'bookingMix': {'standard': 100, 'first': 0},
            'fareTypes': ['Off-Peak', 'Anytime', 'Season'],
        },
    },
    'Elizabeth Line': {
        'id': 'elizabeth-line',
        'alternativeName': 'Crossrail',
        'ownership': 'State (TfL)',
        'sales': {
            'weekBookings': 600, 'prevWeekBookings': 580,
            'weekRevenue': 15000, 'prevWeekRevenue': 14500,
            'avgTicketPrice': 25.00, 'errorRate': 0.9,
        },
        'supply': {
            'routesServed': 1, 'weeklyServices': 1400,
            'stationsServed': 41, 'networkMiles': 73,
            'keyRoutes': ['Shenfield/Abbey Wood–Heathrow/Reading'],
        },
        'competition': {
            'avgHHI': 10000, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'Shenfield–Heathrow/Reading', 'hhi': 10000,
                 'competitors': ['Elizabeth Line'], 'shares': [100]},
            ],
            'competitiveRoutes': 0, 'monopolyRoutes': 1,
        },
        'inventory': {
            'classes': ['Standard'],
            'amenities': ['Wi-Fi', 'Accessible', 'Step-Free'],
            'bookingMix': {'standard': 100, 'first': 0},
            'fareTypes': ['Oyster/Contactless', 'Travelcard'],
        },
    },
    'Lumo': {
        'id': 'lumo',
        'alternativeName': 'Lumo (FirstGroup)',
        'ownership': 'Private (FirstGroup) — Open Access',
        'sales': {
            'weekBookings': 550, 'prevWeekBookings': 510,
            'weekRevenue': 19250, 'prevWeekRevenue': 17340,
            'avgTicketPrice': 35.00, 'errorRate': 1.6,
        },
        'supply': {
            'routesServed': 1, 'weeklyServices': 70,
            'stationsServed': 5, 'networkMiles': 393,
            'keyRoutes': ['London–Edinburgh (ECML)'],
        },
        'competition': {
            'avgHHI': 3400, 'hhiCategory': 'Moderate',
            'routeHHI': [
                {'route': 'London–Edinburgh', 'hhi': 3400,
                 'competitors': ['LNER', 'Lumo', 'Grand Central'], 'shares': [60, 25, 15]},
            ],
            'competitiveRoutes': 1, 'monopolyRoutes': 0,
        },
        'inventory': {
            'classes': ['Standard'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Accessible'],
            'bookingMix': {'standard': 100, 'first': 0},
            'fareTypes': ['Advance', 'Off-Peak'],
        },
    },
    'Hull Trains': {
        'id': 'hull-trains',
        'alternativeName': 'Hull Trains (FirstGroup)',
        'ownership': 'Private (FirstGroup) — Open Access',
        'sales': {
            'weekBookings': 450, 'prevWeekBookings': 430,
            'weekRevenue': 20250, 'prevWeekRevenue': 19350,
            'avgTicketPrice': 45.00, 'errorRate': 2.0,
        },
        'supply': {
            'routesServed': 1, 'weeklyServices': 49,
            'stationsServed': 6, 'networkMiles': 200,
            'keyRoutes': ['London–Hull (via Doncaster)'],
        },
        'competition': {
            'avgHHI': 3900, 'hhiCategory': 'Moderate',
            'routeHHI': [
                {'route': 'London–Hull', 'hhi': 3900,
                 'competitors': ['Hull Trains', 'LNER', 'Grand Central'], 'shares': [45, 35, 20]},
            ],
            'competitiveRoutes': 1, 'monopolyRoutes': 0,
        },
        'inventory': {
            'classes': ['Standard', 'First Class'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Catering', 'Accessible'],
            'bookingMix': {'standard': 75, 'first': 25},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime'],
        },
    },
    'Grand Central': {
        'id': 'grand-central',
        'alternativeName': 'Grand Central (Arriva)',
        'ownership': 'Private (Arriva/DB) — Open Access',
        'sales': {
            'weekBookings': 350, 'prevWeekBookings': 330,
            'weekRevenue': 17500, 'prevWeekRevenue': 16170,
            'avgTicketPrice': 50.00, 'errorRate': 2.2,
        },
        'supply': {
            'routesServed': 2, 'weeklyServices': 42,
            'stationsServed': 10, 'networkMiles': 280,
            'keyRoutes': ['London–Sunderland', 'London–Bradford'],
        },
        'competition': {
            'avgHHI': 3600, 'hhiCategory': 'Moderate',
            'routeHHI': [
                {'route': 'London–Sunderland', 'hhi': 3600,
                 'competitors': ['Grand Central', 'LNER', 'CrossCountry'], 'shares': [40, 40, 20]},
                {'route': 'London–Bradford', 'hhi': 5000,
                 'competitors': ['Grand Central', 'LNER'], 'shares': [50, 50]},
            ],
            'competitiveRoutes': 2, 'monopolyRoutes': 0,
        },
        'inventory': {
            'classes': ['Standard', 'First Class'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Catering', 'Accessible'],
            'bookingMix': {'standard': 70, 'first': 30},
            'fareTypes': ['Advance', 'Off-Peak', 'Anytime'],
        },
    },
    'Heathrow Express': {
        'id': 'heathrow-express',
        'alternativeName': 'HEx',
        'ownership': 'Private (Heathrow Airport Holdings)',
        'sales': {
            'weekBookings': 300, 'prevWeekBookings': 290,
            'weekRevenue': 22500, 'prevWeekRevenue': 21750,
            'avgTicketPrice': 75.00, 'errorRate': 0.8,
        },
        'supply': {
            'routesServed': 1, 'weeklyServices': 490,
            'stationsServed': 3, 'networkMiles': 16,
            'keyRoutes': ['Paddington–Heathrow'],
        },
        'competition': {
            'avgHHI': 5000, 'hhiCategory': 'Moderate',
            'routeHHI': [
                {'route': 'Paddington–Heathrow', 'hhi': 5000,
                 'competitors': ['Heathrow Express', 'Elizabeth Line'], 'shares': [50, 50]},
            ],
            'competitiveRoutes': 1, 'monopolyRoutes': 0,
        },
        'inventory': {
            'classes': ['Express', 'Business First'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Luggage Space', 'Accessible'],
            'bookingMix': {'standard': 70, 'first': 30},
            'fareTypes': ['Advance', 'Express Saver', 'Anytime'],
        },
    },
    'Caledonian Sleeper': {
        'id': 'caledonian-sleeper',
        'alternativeName': 'Sleeper',
        'ownership': 'Private (Serco)',
        'sales': {
            'weekBookings': 200, 'prevWeekBookings': 190,
            'weekRevenue': 30000, 'prevWeekRevenue': 28500,
            'avgTicketPrice': 150.00, 'errorRate': 1.5,
        },
        'supply': {
            'routesServed': 2, 'weeklyServices': 14,
            'stationsServed': 18, 'networkMiles': 480,
            'keyRoutes': ['London–Edinburgh/Glasgow (Lowlander)',
                          'London–Inverness/Aberdeen/Fort William (Highlander)'],
        },
        'competition': {
            'avgHHI': 10000, 'hhiCategory': 'Concentrated',
            'routeHHI': [
                {'route': 'London–Scotland (Sleeper)', 'hhi': 10000,
                 'competitors': ['Caledonian Sleeper'], 'shares': [100]},
            ],
            'competitiveRoutes': 0, 'monopolyRoutes': 2,
        },
        'inventory': {
            'classes': ['Seated', 'Classic Room', 'Club Room', 'Caledonian Double'],
            'amenities': ['Lounge Car', 'Breakfast Included', 'En-suite (Club)', 'Accessible'],
            'bookingMix': {'standard': 40, 'first': 60},
            'fareTypes': ['Advance', 'Flexible'],
        },
    },
    'National Express': {
        'id': 'national-express',
        'alternativeName': 'NX Coach',
        'ownership': 'Private (National Express Group)',
        'sales': {
            'weekBookings': 1000, 'prevWeekBookings': 960,
            'weekRevenue': 25000, 'prevWeekRevenue': 24000,
            'avgTicketPrice': 25.00, 'errorRate': 1.8,
        },
        'supply': {
            'routesServed': 40, 'weeklyServices': 1800,
            'stationsServed': 0, 'networkMiles': 3000,
            'keyRoutes': ['London–Birmingham', 'London–Manchester',
                          'London–Bristol', 'London–Cardiff',
                          'London–Airports'],
        },
        'competition': {
            'avgHHI': 5200, 'hhiCategory': 'Moderate',
            'routeHHI': [
                {'route': 'London–Birmingham (Coach)', 'hhi': 5000,
                 'competitors': ['National Express', 'FlixBus'], 'shares': [70, 30]},
                {'route': 'London–Manchester (Coach)', 'hhi': 5400,
                 'competitors': ['National Express', 'FlixBus'], 'shares': [73, 27]},
            ],
            'competitiveRoutes': 40, 'monopolyRoutes': 0,
        },
        'inventory': {
            'classes': ['Standard', 'Premium (select routes)'],
            'amenities': ['Wi-Fi', 'Power Sockets', 'Accessible', 'Luggage Hold'],
            'bookingMix': {'standard': 92, 'first': 8},
            'fareTypes': ['Advance', 'Flexible', 'Coachcard'],
        },
    },
}


def generate_daily_data(base_bookings, avg_price, error_rate):
    """Generate 30 days of sample daily data ending on 2026-02-21."""
    data = []
    end_date = datetime(2026, 2, 21)
    random.seed(hash(str(base_bookings) + str(avg_price)))

    for i in range(29, -1, -1):
        d = end_date - timedelta(days=i)
        dow = d.weekday()  # 0=Mon
        # Weekend dip for most TOCs
        dow_factor = 0.7 if dow >= 5 else (1.1 if dow in [3, 4] else 1.0)
        # Add some randomness
        noise = random.uniform(0.88, 1.12)
        daily_avg = base_bookings / 7.0
        bookings = max(10, int(daily_avg * dow_factor * noise))
        revenue = round(bookings * avg_price * random.uniform(0.95, 1.05))
        failures = max(1, int(bookings * (error_rate / 100) * random.uniform(0.5, 1.5)))
        data.append({
            'date': d.strftime('%Y-%m-%d'),
            'bookings': bookings,
            'revenue': revenue,
            'failures': failures,
        })
    return data


def build():
    with open(INPUT_PATH, 'r') as f:
        notion = json.load(f)

    items = notion.get('items', {})

    # Filter UK carriers (Geo contains "UK")
    uk_carriers = []
    for notion_id, item in items.items():
        props = item.get('properties', {})
        geo = props.get('Geo', [])
        if any('UK' in g for g in geo):
            uk_carriers.append((notion_id, item))

    # Sort alphabetically by name
    uk_carriers.sort(key=lambda x: x[1]['properties']['Name'])

    carriers = []
    for notion_id, item in uk_carriers:
        props = item['properties']
        name = props['Name']
        enrichment = ENRICHMENT.get(name)

        if not enrichment:
            print(f"WARNING: No enrichment data for '{name}' — skipping")
            continue

        carrier = {
            'id': enrichment['id'],
            'notionId': notion_id,
            'name': name,
            'alternativeName': enrichment.get('alternativeName', props.get('Alternative name', '')),
            'mode': props.get('Mode', ['Rail'])[0] if props.get('Mode') else 'Rail',
            'ownership': enrichment.get('ownership', ''),
            'nationalGrouping': props.get('National grouping', 'RDG / GBR'),
            'notionUrl': item.get('url', ''),
            'wikipediaUrl': props.get('Wikipedia', ''),
            'sales': enrichment['sales'].copy(),
            'supply': enrichment['supply'].copy(),
            'competition': enrichment['competition'].copy(),
            'inventory': enrichment['inventory'].copy(),
        }

        # Add daily data for top carriers
        if name in TOP_CARRIERS_WITH_DAILY:
            s = enrichment['sales']
            carrier['sales']['dailyData'] = generate_daily_data(
                s['weekBookings'], s['avgTicketPrice'], s['errorRate']
            )

        carriers.append(carrier)

    output = {
        'dateGenerated': datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ'),
        'source': 'Notion + sample enrichment',
        'carriers': carriers,
    }

    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    with open(OUTPUT_PATH, 'w') as f:
        json.dump(output, f, indent=2, ensure_ascii=False)

    print(f"Generated {OUTPUT_PATH}")
    print(f"  — {len(carriers)} UK carriers")
    print(f"  — {len([c for c in carriers if 'dailyData' in c.get('sales', {})])} with daily data")


if __name__ == '__main__':
    build()
