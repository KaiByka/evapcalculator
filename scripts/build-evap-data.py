#!/usr/bin/env python3
"""
build-evap-data.py — generates and validates the structured JSON data bases in src/data/:

  src/data/evap-models.json   — Canadian-market EV/PHEV nameplates with real trim ladders
  src/data/provinces.json     — all 13 Canadian provinces & territories (2026/2027 rules)
  src/data/comparisons.json   — 40 most-searched EV/PHEV comparisons

Supports the MAX_MODEL_PAGES env var: when set, only the N most popular nameplates are
emitted into evap-models.json (model detail pages are then capped to the same N).

Run:  python3 scripts/build-evap-data.py
"""

import json
import os
import re
import sys
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "src", "data")

TODAY = date.today().isoformat()

# ---------------------------------------------------------------------------
# Static reference data
# ---------------------------------------------------------------------------

# Freight & PDI per make (CAD, realistic 2026 values, within the 2,000–2,600 band)
FREIGHT_PDI = {
    "Chevrolet": 2095,
    "GMC": 2495,
    "Cadillac": 2495,
    "Tesla": 2100,
    "Hyundai": 2100,
    "Kia": 2095,
    "Ford": 2095,
    "Lincoln": 2295,
    "Volkswagen": 2095,
    "Nissan": 2095,
    "Toyota": 2095,
    "Lexus": 2295,
    "Honda": 2095,
    "Acura": 2145,
    "Subaru": 2095,
    "Mazda": 2095,
    "Mitsubishi": 2095,
    "Dodge": 2095,
    "Chrysler": 2295,
    "Jeep": 2095,
    "Ram": 2595,
    "Volvo": 2295,
    "Polestar": 2295,
    "BMW": 2495,
    "Mercedes-Benz": 2495,
    "Audi": 2395,
    "Porsche": 2595,
    "Genesis": 2395,
    "MINI": 2095,
    "Fiat": 2095,
    "BYD": 2095,
    "Rivian": 2495,
    "Lucid": 2495,
}

# Countries covered by Canada's FTA network for EVAP purposes
FTA_COUNTRIES = {
    "Canada", "USA", "Mexico",
    "South Korea", "Japan",
    # EU member states
    "Germany", "Belgium", "Sweden", "Hungary", "Slovakia", "Poland", "Italy",
    "France", "Spain", "Czechia", "Netherlands", "Austria", "Portugal", "Finland",
    "Ireland", "Denmark", "Greece", "Romania", "Bulgaria", "Croatia", "Slovenia",
    "Estonia", "Latvia", "Lithuania", "Luxembourg", "Malta", "Cyprus",
}

# ---------------------------------------------------------------------------
# Model catalogue
# Each entry: make, model, drivetrain (BEV/PHEV), assembly country,
# trims = (trim_name, msrp_cad, range_km, battery_kwh)
# ---------------------------------------------------------------------------

MODELS = [
    # --- Chevrolet ---
    dict(make="Chevrolet", model="Equinox EV", drivetrain="BEV", country="Mexico", rank=1,
         trims=[("LT", 46995, 480, 85.0), ("2LT AWD", 49995, 460, 85.0), ("RS", 53995, 440, 85.0)]),
    dict(make="Chevrolet", model="Blazer EV", drivetrain="BEV", country="USA", rank=6,
         trims=[("LT", 51995, 515, 102.0), ("RS", 58995, 480, 102.0), ("SS", 70995, 460, 102.0)]),
    dict(make="Chevrolet", model="Silverado EV", drivetrain="BEV", country="Canada", rank=11,
         trims=[("WT", 72995, 708, 205.0), ("Trail Boss", 96495, 640, 205.0), ("RST", 104795, 620, 205.0)]),
    dict(make="Chevrolet", model="Bolt EV", drivetrain="BEV", country="USA", rank=30,
         trims=[("LT", 37995, 417, 65.0), ("2LT", 41495, 417, 65.0)]),
    # --- GMC ---
    dict(make="GMC", model="Sierra EV", drivetrain="BEV", country="Canada", rank=14,
         trims=[("Elevation", 79995, 740, 205.0), ("Denali", 119995, 640, 205.0)]),
    dict(make="GMC", model="Hummer EV Pickup", drivetrain="BEV", country="USA", rank=48,
         trims=[("EV2", 99995, 530, 212.0), ("EV3X", 114995, 500, 212.0)]),
    dict(make="GMC", model="Hummer EV SUV", drivetrain="BEV", country="USA", rank=52,
         trims=[("EV2X", 94995, 560, 177.0), ("EV3X", 109995, 530, 177.0)]),
    # --- Cadillac ---
    dict(make="Cadillac", model="Lyriq", drivetrain="BEV", country="USA", rank=22,
         trims=[("Luxury", 64995, 494, 102.0), ("Sport", 69995, 480, 102.0), ("V", 84995, 450, 102.0)]),
    dict(make="Cadillac", model="Optiq", drivetrain="BEV", country="Mexico", rank=34,
         trims=[("Luxury", 59995, 480, 102.0), ("Sport", 63995, 470, 102.0)]),
    dict(make="Cadillac", model="Escalade IQ", drivetrain="BEV", country="USA", rank=58,
         trims=[("Luxury", 124995, 740, 205.0), ("Sport", 134995, 720, 205.0)]),
    # --- Tesla ---
    dict(make="Tesla", model="Model 3", drivetrain="BEV", country="USA", rank=2,
         trims=[("RWD", 49990, 513, 60.0), ("Long Range", 61990, 647, 82.0), ("Performance", 74990, 567, 82.0)]),
    dict(make="Tesla", model="Model Y", drivetrain="BEV", country="USA", rank=3,
         trims=[("RWD", 52995, 533, 62.5), ("Long Range", 62990, 660, 75.0), ("Performance", 69990, 585, 75.0)]),
    dict(make="Tesla", model="Model S", drivetrain="BEV", country="USA", rank=40,
         trims=[("Dual Motor AWD", 99990, 674, 100.0), ("Plaid", 119990, 600, 100.0)]),
    # --- Hyundai ---
    dict(make="Hyundai", model="Ioniq 5", drivetrain="BEV", country="South Korea", rank=4,
         trims=[("Preferred", 48499, 420, 77.4), ("Preferred Long Range", 55999, 488, 84.0), ("Ultimate", 59999, 488, 84.0)]),
    dict(make="Hyundai", model="Ioniq 6", drivetrain="BEV", country="South Korea", rank=8,
         trims=[("Preferred", 51999, 510, 77.4), ("Limited", 59999, 510, 77.4), ("N Line", 64999, 488, 84.0)]),
    dict(make="Hyundai", model="Kona Electric", drivetrain="BEV", country="South Korea", rank=12,
         trims=[("Preferred", 42999, 415, 64.0), ("Ultimate", 47999, 415, 64.0)]),
    dict(make="Hyundai", model="Tucson PHEV", drivetrain="PHEV", country="South Korea", rank=24,
         trims=[("Luxury", 46999, 62, 25.7), ("Ultimate", 49999, 62, 25.7)]),
    dict(make="Hyundai", model="Santa Fe PHEV", drivetrain="PHEV", country="USA", rank=38,
         trims=[("Preferred", 47999, 56, 25.7), ("Limited", 51999, 56, 25.7)]),
    # --- Kia ---
    dict(make="Kia", model="EV6", drivetrain="BEV", country="South Korea", rank=5,
         trims=[("Light", 49995, 505, 84.0), ("Wind", 55995, 505, 84.0), ("GT-Line", 60995, 480, 84.0), ("GT", 67995, 452, 84.0)]),
    dict(make="Kia", model="EV9", drivetrain="BEV", country="South Korea", rank=16,
         trims=[("Light", 59995, 505, 99.8), ("Land", 64995, 500, 99.8), ("GT-Line", 69995, 470, 99.8)]),
    dict(make="Kia", model="EV3", drivetrain="BEV", country="South Korea", rank=28,
         trims=[("Air", 44995, 436, 81.4), ("Wind", 49995, 436, 81.4)]),
    dict(make="Kia", model="Niro EV", drivetrain="BEV", country="South Korea", rank=18,
         trims=[("Wave", 44995, 385, 64.8), ("Wind", 47995, 385, 64.8)]),
    dict(make="Kia", model="Sportage PHEV", drivetrain="PHEV", country="South Korea", rank=26,
         trims=[("EX", 46995, 61, 25.7), ("X-Pro", 51995, 61, 25.7)]),
    dict(make="Kia", model="Sorento PHEV", drivetrain="PHEV", country="South Korea", rank=36,
         trims=[("EX", 48995, 59, 25.7), ("SX Limited", 53995, 59, 25.7)]),
    # --- Ford ---
    dict(make="Ford", model="Mustang Mach-E", drivetrain="BEV", country="Mexico", rank=7,
         trims=[("Select", 49995, 505, 91.0), ("Premium", 56995, 505, 91.0), ("GT", 64995, 480, 91.0)]),
    dict(make="Ford", model="F-150 Lightning", drivetrain="BEV", country="USA", rank=10,
         trims=[("XLT", 64995, 515, 131.0), ("Lariat", 84995, 515, 131.0), ("Platinum", 99995, 480, 131.0)]),
    dict(make="Ford", model="Explorer EV", drivetrain="BEV", country="Germany", rank=44,
         trims=[("Active", 54995, 420, 77.0), ("ST-Line", 59995, 420, 77.0)]),
    # --- Volkswagen ---
    dict(make="Volkswagen", model="ID.4", drivetrain="BEV", country="USA", rank=9,
         trims=[("Pro", 49995, 550, 77.0), ("Pro S", 54995, 575, 82.0)]),
    dict(make="Volkswagen", model="ID. Buzz", drivetrain="BEV", country="Germany", rank=32,
         trims=[("Pro", 59995, 425, 82.0), ("Pro S", 64995, 425, 86.0)]),
    dict(make="Volkswagen", model="ID.7", drivetrain="BEV", country="Germany", rank=46,
         trims=[("Pro", 62995, 615, 86.0), ("Tourer", 67995, 615, 86.0)]),
    # --- Nissan ---
    dict(make="Nissan", model="Leaf", drivetrain="BEV", country="USA", rank=20,
         trims=[("S", 39995, 343, 62.0), ("SV Plus", 44995, 343, 62.0)]),
    dict(make="Nissan", model="Ariya", drivetrain="BEV", country="Japan", rank=15,
         trims=[("Engage+", 54995, 533, 87.0), ("Venture+", 59995, 533, 87.0), ("Evolve+", 63995, 510, 87.0), ("Platinum+", 69995, 480, 87.0)]),
    # --- Toyota / Lexus ---
    dict(make="Toyota", model="bZ4X", drivetrain="BEV", country="Japan", rank=23,
         trims=[("LE", 46995, 406, 71.4), ("XLE", 51995, 406, 71.4)]),
    dict(make="Toyota", model="RAV4 PHEV", drivetrain="PHEV", country="Canada", rank=13,
         trims=[("SE", 46995, 68, 18.1), ("XSE", 52995, 68, 18.1)]),
    dict(make="Toyota", model="Prius PHEV", drivetrain="PHEV", country="Japan", rank=27,
         trims=[("XSE", 39995, 87, 13.6), ("XSE Prime", 44995, 87, 13.6)]),
    dict(make="Lexus", model="RZ 450e", drivetrain="BEV", country="Japan", rank=42,
         trims=[("Premium", 69995, 440, 71.4), ("F Sport", 84995, 420, 71.4)]),
    dict(make="Lexus", model="NX 450h+", drivetrain="PHEV", country="Japan", rank=50,
         trims=[("Luxury", 69995, 61, 18.1)]),
    dict(make="Lexus", model="RX 450h+", drivetrain="PHEV", country="Canada", rank=54,
         trims=[("Ultra Premium", 74995, 65, 18.1)]),
    dict(make="Lexus", model="TX 500h+", drivetrain="PHEV", country="Japan", rank=60,
         trims=[("Executive", 94995, 65, 18.1)]),
    # --- Honda / Acura ---
    dict(make="Honda", model="Prologue", drivetrain="BEV", country="Mexico", rank=17,
         trims=[("EX", 52995, 493, 85.0), ("Elite", 59995, 493, 85.0), ("Touring", 64995, 470, 85.0)]),
    dict(make="Acura", model="ZDX", drivetrain="BEV", country="USA", rank=49,
         trims=[("A-Spec", 69995, 460, 102.0), ("Type S", 94995, 440, 102.0)]),
    # --- Subaru / Mazda / Mitsubishi ---
    dict(make="Subaru", model="Solterra", drivetrain="BEV", country="Japan", rank=25,
         trims=[("Base", 49995, 410, 71.4), ("Touring", 54995, 410, 71.4)]),
    dict(make="Mazda", model="CX-90 PHEV", drivetrain="PHEV", country="Japan", rank=35,
         trims=[("GS", 51995, 42, 17.8), ("GT", 58995, 42, 17.8)]),
    dict(make="Mitsubishi", model="Outlander PHEV", drivetrain="PHEV", country="Japan", rank=19,
         trims=[("ES", 46995, 61, 20.0), ("SE", 51995, 61, 20.0), ("GT", 55995, 61, 20.0)]),
    dict(make="Mitsubishi", model="Eclipse Cross PHEV", drivetrain="PHEV", country="Japan", rank=45,
         trims=[("ES", 44995, 55, 16.6)]),
    # --- Stellantis ---
    dict(make="Dodge", model="Charger Daytona EV", drivetrain="BEV", country="Canada", rank=21,
         trims=[("R/T", 54995, 510, 100.5), ("Scat Pack", 69995, 480, 100.5)]),
    dict(make="Chrysler", model="Pacifica PHEV", drivetrain="PHEV", country="Canada", rank=29,
         trims=[("Touring L", 54995, 53, 16.0), ("Limited", 64995, 53, 16.0)]),
    dict(make="Jeep", model="Wrangler 4xe", drivetrain="PHEV", country="USA", rank=31,
         trims=[("Sport", 54995, 35, 17.0), ("Sahara", 59995, 35, 17.0), ("Rubicon", 64995, 35, 17.0)]),
    dict(make="Jeep", model="Grand Cherokee 4xe", drivetrain="PHEV", country="USA", rank=41,
         trims=[("Laredo", 59995, 40, 17.0), ("Limited", 64995, 40, 17.0), ("Summit", 74995, 40, 17.0)]),
    dict(make="Jeep", model="Wagoneer S", drivetrain="BEV", country="USA", rank=56,
         trims=[("Standard", 69995, 473, 94.0), ("Launch Edition", 79995, 473, 94.0)]),
    dict(make="Ram", model="1500 REV", drivetrain="BEV", country="USA", rank=47,
         trims=[("Tradesman", 79995, 654, 229.0), ("Laramie", 94995, 554, 229.0)]),
    # --- Volvo ---
    dict(make="Volvo", model="EX30", drivetrain="BEV", country="China", rank=33,
         trims=[("Core Single Motor", 44995, 428, 59.4), ("Twin Motor (Ghent)", 54995, 480, 78.0)]),
    dict(make="Volvo", model="EX90", drivetrain="BEV", country="USA", rank=43,
         trims=[("Core", 79995, 530, 111.0), ("Ultra", 89995, 530, 111.0)]),
    dict(make="Volvo", model="XC40 Recharge", drivetrain="BEV", country="Belgium", rank=37,
         trims=[("Core", 49995, 424, 78.0), ("Ultra", 54995, 424, 78.0)]),
    dict(make="Volvo", model="XC90 Recharge", drivetrain="PHEV", country="Sweden", rank=55,
         trims=[("Core", 74995, 50, 18.8), ("Ultra", 84995, 50, 18.8)]),
    # --- Polestar ---
    dict(make="Polestar", model="Polestar 2", drivetrain="BEV", country="China", rank=39,
         trims=[("Standard Range", 49995, 540, 78.0), ("Long Range Dual Motor", 55995, 654, 78.0)]),
    dict(make="Polestar", model="Polestar 3", drivetrain="BEV", country="USA", rank=53,
         trims=[("Long Range Dual Motor", 74995, 531, 111.0), ("Performance", 84995, 531, 111.0)]),
    # --- BMW ---
    dict(make="BMW", model="i4", drivetrain="BEV", country="Germany", rank=57,
         trims=[("eDrive40", 59995, 590, 83.9), ("M50", 74995, 510, 83.9)]),
    dict(make="BMW", model="iX", drivetrain="BEV", country="Germany", rank=59,
         trims=[("xDrive50", 89995, 520, 108.7)]),
    dict(make="BMW", model="iX3", drivetrain="BEV", country="Hungary", rank=61,
         trims=[("xDrive30", 74995, 700, 108.0)]),
    dict(make="BMW", model="i5", drivetrain="BEV", country="Germany", rank=62,
         trims=[("eDrive40", 74995, 575, 81.2), ("M60", 94995, 500, 81.2)]),
    dict(make="BMW", model="i7", drivetrain="BEV", country="Germany", rank=66,
         trims=[("xDrive60", 124995, 625, 101.7)]),
    dict(make="BMW", model="330e", drivetrain="PHEV", country="Germany", rank=63,
         trims=[("Base", 49995, 40, 18.8)]),
    dict(make="BMW", model="X5 xDrive50e", drivetrain="PHEV", country="USA", rank=64,
         trims=[("Base", 74995, 110, 25.1)]),
    # --- Mercedes-Benz ---
    dict(make="Mercedes-Benz", model="EQE SUV", drivetrain="BEV", country="USA", rank=65,
         trims=[("EQE 350+", 74995, 505, 96.1), ("EQE 500 4MATIC", 89995, 490, 96.1)]),
    dict(make="Mercedes-Benz", model="EQS SUV", drivetrain="BEV", country="USA", rank=67,
         trims=[("EQS 450+", 119995, 725, 118.0), ("EQS 580 4MATIC", 139995, 675, 118.0)]),
    dict(make="Mercedes-Benz", model="EQA 250", drivetrain="BEV", country="Hungary", rank=68,
         trims=[("Base", 54995, 426, 70.5)]),
    dict(make="Mercedes-Benz", model="EQB 300", drivetrain="BEV", country="Hungary", rank=69,
         trims=[("Base", 59995, 419, 70.5)]),
    dict(make="Mercedes-Benz", model="GLC 350e", drivetrain="PHEV", country="USA", rank=70,
         trims=[("Base", 59995, 100, 25.1)]),
    # --- Audi ---
    dict(make="Audi", model="Q4 e-tron", drivetrain="BEV", country="Germany", rank=71,
         trims=[("40", 49995, 533, 82.0), ("45", 54995, 520, 82.0), ("S", 59995, 480, 82.0)]),
    dict(make="Audi", model="Q8 e-tron", drivetrain="BEV", country="Belgium", rank=72,
         trims=[("Base", 74995, 483, 114.0), ("S", 84995, 483, 114.0)]),
    dict(make="Audi", model="A6 e-tron", drivetrain="BEV", country="Germany", rank=73,
         trims=[("Base", 69995, 625, 94.5)]),
    # --- Porsche ---
    dict(make="Porsche", model="Macan EV", drivetrain="BEV", country="Germany", rank=74,
         trims=[("Base", 84995, 613, 100.0), ("4S", 94995, 590, 100.0)]),
    dict(make="Porsche", model="Taycan", drivetrain="BEV", country="Germany", rank=75,
         trims=[("Base", 109995, 630, 105.0), ("Turbo", 149995, 560, 105.0)]),
    dict(make="Porsche", model="Cayenne E-Hybrid", drivetrain="PHEV", country="Slovakia", rank=76,
         trims=[("Base", 89995, 90, 25.9)]),
    # --- Genesis ---
    dict(make="Genesis", model="GV60", drivetrain="BEV", country="South Korea", rank=77,
         trims=[("Advanced", 74995, 405, 77.4), ("Performance", 84995, 405, 77.4)]),
    dict(make="Genesis", model="Electrified GV70", drivetrain="BEV", country="South Korea", rank=78,
         trims=[("Base", 64995, 436, 82.4)]),
    dict(make="Genesis", model="Electrified G80", drivetrain="BEV", country="South Korea", rank=79,
         trims=[("Base", 69995, 446, 82.4)]),
    # --- MINI / Fiat / BYD / Rivian / Lucid ---
    dict(make="MINI", model="Cooper SE", drivetrain="BEV", country="China", rank=80,
         trims=[("Classic", 44995, 270, 32.6)]),
    dict(make="Fiat", model="500e", drivetrain="BEV", country="Mexico", rank=81,
         trims=[("Base", 49995, 240, 42.0)]),
    dict(make="BYD", model="Atto 3", drivetrain="BEV", country="China", rank=82,
         trims=[("Comfort", 44995, 480, 60.5)]),
    dict(make="BYD", model="Seal", drivetrain="BEV", country="China", rank=83,
         trims=[("Comfort", 49995, 650, 82.5)]),
    dict(make="BYD", model="Song Plus PHEV", drivetrain="PHEV", country="China", rank=84,
         trims=[("Comfort", 49995, 90, 18.3)]),
    dict(make="Rivian", model="R1T", drivetrain="BEV", country="USA", rank=85,
         trims=[("Dual Motor", 99995, 675, 149.0), ("Tri Motor", 129995, 640, 149.0)]),
    dict(make="Rivian", model="R1S", drivetrain="BEV", country="USA", rank=86,
         trims=[("Dual Motor", 104995, 660, 149.0)]),
    dict(make="Lucid", model="Air", drivetrain="BEV", country="USA", rank=87,
         trims=[("Pure", 89995, 839, 112.0), ("Touring", 109995, 808, 112.0), ("Grand Touring", 139995, 725, 112.0)]),
]

# ---------------------------------------------------------------------------
# Provinces & territories (2026/2027 rules)
# ---------------------------------------------------------------------------

PROVINCES = [
    dict(code="AB", name="Alberta", tax_rate=0.05, tax_label="5% GST", tax_type="flat", name_fr="Alberta", tax_label_fr="TPS 5 %",
         provincial_rebate=dict(amount_bev=0, amount_phev=0, status="none", max_msrp=None,
                                 note="No provincial EV rebate in Alberta. Note: a $200/year EV registration fee applies at renewal.", note_fr="Aucun rabais provincial pour les VÉ en Alberta. Note : frais d'immatriculation de 200 $/an pour les VÉ au renouvellement.")),
    dict(code="BC", name="British Columbia", tax_rate=0.05, tax_label="5% GST + progressive PST (luxury tiers above $55,000)", tax_type="bc_progressive", name_fr="Colombie-Britannique", tax_label_fr="TPS 5 % + TVP progressive (tranches de luxe au-dessus de 55 000 $)",
         pst_tiers=[(0, 0.07), (55000, 0.08), (56000, 0.09), (57000, 0.10), (125000, 0.15)],
         provincial_rebate=dict(amount_bev=0, amount_phev=0, status="paused", max_msrp=None,
                                 note="The provincial CleanBC Go Electric rebate program is currently paused; only the federal EVAP incentive applies.", note_fr="Le programme provincial de rabais CleanBC Go Electric est présentement suspendu ; seule la subvention fédérale s'applique.")),
    dict(code="MB", name="Manitoba", tax_rate=0.12, tax_label="12% GST + RST", tax_type="flat", name_fr="Manitoba", tax_label_fr="TPS + TVP 12 %",
         provincial_rebate=dict(amount_bev=4000, amount_phev=4000, status="conditional", max_msrp=70000,
                                 excluded_makes=["Tesla"], excluded_countries=["China"],
                                 note="Manitoba EV Rebate of up to $4,000 for vehicles with an MSRP up to $70,000. Tesla vehicles and China-assembled EVs are excluded.", note_fr="Rabais VÉ du Manitoba jusqu'à 4 000 $ pour les véhicules dont le PDSF atteint 70 000 $. Les Tesla et les véhicules assemblés en Chine sont exclus.")),
    dict(code="NB", name="New Brunswick", tax_rate=0.15, tax_label="15% HST", tax_type="flat", name_fr="Nouveau-Brunswick", tax_label_fr="TVH 15 %",
         provincial_rebate=dict(amount_bev=5000, amount_phev=5000, status="conditional", max_msrp=None,
                                 note="Plug-In NB offers up to $5,000 at the point of sale for eligible plug-in vehicles.", note_fr="Plug-In NB offre jusqu'à 5 000 $ au point de vente pour les véhicules admissibles.")),
    dict(code="NL", name="Newfoundland and Labrador", tax_rate=0.15, tax_label="15% HST", tax_type="flat", name_fr="Terre-Neuve-et-Labrador", tax_label_fr="TVH 15 %",
         provincial_rebate=dict(amount_bev=2500, amount_phev=2500, status="conditional", max_msrp=None,
                                 note="The NL EV rebate offers up to $2,500 for eligible plug-in vehicles.", note_fr="Le rabais de Terre-Neuve-et-Labrador offre jusqu'à 2 500 $ pour les véhicules admissibles.")),
    dict(code="NS", name="Nova Scotia", tax_rate=0.14, tax_label="14% HST", tax_type="flat", name_fr="Nouvelle-Écosse", tax_label_fr="TVH 14 %",
         provincial_rebate=dict(amount_bev=0, amount_phev=0, status="paused", max_msrp=None,
                                 note="Nova Scotia's provincial EV incentive is currently paused; only the federal EVAP incentive applies.", note_fr="L'incitatif provincial de la Nouvelle-Écosse est présentement suspendu ; seule la subvention fédérale s'applique.")),
    dict(code="NT", name="Northwest Territories", tax_rate=0.05, tax_label="5% GST", tax_type="flat", name_fr="Territoires du Nord-Ouest", tax_label_fr="TPS 5 %",
         provincial_rebate=dict(amount_bev=5000, amount_phev=5000, status="active", max_msrp=None,
                                 note="Arctic Energy Alliance offers up to $5,000 for eligible EVs in the NWT.", note_fr="L'Arctic Energy Alliance offre jusqu'à 5 000 $ pour les VÉ admissibles dans les Territoires du Nord-Ouest.")),
    dict(code="NU", name="Nunavut", tax_rate=0.05, tax_label="5% GST", tax_type="flat", name_fr="Nunavut", tax_label_fr="TPS 5 %",
         provincial_rebate=dict(amount_bev=0, amount_phev=0, status="none", max_msrp=None,
                                 note="No territorial EV incentive in Nunavut; only the federal EVAP incentive applies.", note_fr="Aucun incitatif territorial au Nunavut ; seule la subvention fédérale s'applique.")),
    dict(code="ON", name="Ontario", tax_rate=0.13, tax_label="13% HST", tax_type="flat", name_fr="Ontario", tax_label_fr="TVH 13 %",
         provincial_rebate=dict(amount_bev=0, amount_phev=0, status="none", max_msrp=None,
                                 note="Ontario has no provincial EV rebate; only the federal EVAP incentive applies.", note_fr="Aucun rabais provincial en Ontario ; seule la subvention fédérale s'applique.")),
    dict(code="PE", name="Prince Edward Island", tax_rate=0.15, tax_label="15% HST", tax_type="flat", name_fr="Île-du-Prince-Édouard", tax_label_fr="TVH 15 %",
         provincial_rebate=dict(amount_bev=4000, amount_phev=4000, status="active", max_msrp=None,
                                 note="PEI offers a point-of-sale rebate of up to $4,000 on eligible plug-in vehicles.", note_fr="L'Île-du-Prince-Édouard offre un rabais au point de vente jusqu'à 4 000 $ sur les véhicules admissibles.")),
    dict(code="QC", name="Quebec", tax_rate=0.14975, tax_label="14.975% GST + QST", tax_type="flat", name_fr="Québec", tax_label_fr="TPS 5 % + TVQ 9,975 % (14,975 % au total)",
         provincial_rebate=dict(amount_bev=2000, amount_phev=1000, status="active", max_msrp=50000,
                                 bev_tiers=[{"below": 40000, "amount": 3000}, {"upto": 50000, "amount": 2000}],
                                 legacy_until_year=2026,
                                 legacy=dict(max_msrp=65000, amount_bev=2000, amount_phev=2000),
                                 note="Roulez vert extended for 2027-2028 (Government of Quebec decision of December 10, 2026): from January 1, 2027 the MSRP cap drops from $65,000 to $50,000 (no Canadian-built exemption) - BEV under $40,000 MSRP gets $3,000 (up to $8,000 with federal EVAP), BEV $40,000-$50,000 gets $2,000 (up to $7,000), new PHEV or used EV gets $1,000 (up to $3,500 for a new PHEV), above $50,000 MSRP gets $0. The previous flat $2,000 applied through December 31, 2026. Note: Tesla also drops its $2,000 Quebec discount on January 1, 2027.",
                                 note_fr="Roulez vert est prolongé pour 2027-2028 (décision du gouvernement du Québec du 10 décembre 2026) : à compter du 1er janvier 2027, le plafond du PDSF passe de 65 000 $ à 50 000 $ (sans exemption pour les véhicules assemblés au Canada) - VZB sous 40 000 $ de PDSF : 3 000 $ (jusqu'à 8 000 $ avec la VZE fédérale), VZB de 40 000 $ à 50 000 $ : 2 000 $ (jusqu'à 7 000 $), VHR neuf ou VÉ d'occasion : 1 000 $ (jusqu'à 3 500 $ pour un VHR neuf), au-dessus de 50 000 $ de PDSF : 0 $. L'ancien rabais forfaitaire de 2 000 $ s'appliquait jusqu'au 31 décembre 2026. Note : Tesla retire aussi son rabais québécois de 2 000 $ le 1er janvier 2027.")),
    dict(code="SK", name="Saskatchewan", tax_rate=0.11, tax_label="11% GST + PST", tax_type="flat", name_fr="Saskatchewan", tax_label_fr="TPS + TVP 11 %",
         provincial_rebate=dict(amount_bev=0, amount_phev=0, status="none", max_msrp=None,
                                 note="No provincial EV rebate in Saskatchewan. Note: a $150/year road-use fee applies to EVs at registration.", note_fr="Aucun rabais provincial en Saskatchewan. Note : frais d'utilisation routière de 150 $/an pour les VÉ à l'immatriculation.")),
    dict(code="YT", name="Yukon", tax_rate=0.05, tax_label="5% GST", tax_type="flat", name_fr="Yukon", tax_label_fr="TPS 5 %",
         provincial_rebate=dict(amount_bev=5000, amount_phev=3000, status="active", max_msrp=None,
                                 note="Yukon's Good Energy rebate offers up to $5,000 for BEVs and $3,000 for PHEVs.", note_fr="Le rabais Good Energy du Yukon offre jusqu'à 5 000 $ pour les VZB et 3 000 $ pour les VHR.")),
]

# ---------------------------------------------------------------------------
# Comparisons (40 most-searched pairs)
# ---------------------------------------------------------------------------

COMPARISON_PAIRS = [
    ("chevrolet/equinox-ev", "hyundai/ioniq-5"),
    ("chevrolet/blazer-ev", "ford/mustang-mach-e"),
    ("tesla/model-y", "ford/mustang-mach-e"),
    ("tesla/model-3", "hyundai/ioniq-6"),
    ("toyota/rav4-phev", "mitsubishi/outlander-phev"),
    ("hyundai/kona-electric", "kia/niro-ev"),
    ("volkswagen/id4", "nissan/ariya"),
    ("kia/ev6", "hyundai/ioniq-5"),
    ("kia/ev9", "volvo/ex90"),
    ("ford/f-150-lightning", "chevrolet/silverado-ev"),
    ("gmc/sierra-ev", "ram/1500-rev"),
    ("volkswagen/id-buzz", "chrysler/pacifica-phev"),
    ("dodge/charger-daytona-ev", "tesla/model-3"),
    ("hyundai/tucson-phev", "kia/sportage-phev"),
    ("toyota/prius-phev", "hyundai/ioniq-6"),
    ("subaru/solterra", "toyota/bz4x"),
    ("honda/prologue", "volkswagen/id4"),
    ("nissan/leaf", "hyundai/kona-electric"),
    ("bmw/i4", "tesla/model-3"),
    ("audi/q4-e-tron", "bmw/i4"),
    ("mercedes-benz/eqe-suv", "bmw/ix"),
    ("volvo/ex30", "mini/cooper-se"),
    ("polestar/polestar-2", "volvo/ex30"),
    ("porsche/macan-ev", "tesla/model-y"),
    ("cadillac/lyriq", "genesis/gv60"),
    ("hyundai/santa-fe-phev", "mitsubishi/outlander-phev"),
    ("kia/sorento-phev", "toyota/rav4-phev"),
    ("jeep/wrangler-4xe", "ford/f-150-lightning"),
    ("chrysler/pacifica-phev", "kia/sorento-phev"),
    ("lexus/rz-450e", "audi/q4-e-tron"),
    ("tesla/model-y", "kia/ev6"),
    ("chevrolet/bolt-ev", "nissan/leaf"),
    ("volkswagen/id7", "tesla/model-3"),
    ("ford/explorer-ev", "hyundai/ioniq-5"),
    ("gmc/hummer-ev-pickup", "rivian/r1t"),
    ("bmw/ix3", "mercedes-benz/eqa-250"),
    ("audi/q8-e-tron", "bmw/ix"),
    ("porsche/taycan", "lucid/air"),
    ("toyota/bz4x", "nissan/ariya"),
    ("kia/ev3", "hyundai/kona-electric"),
]

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def slugify(text: str) -> str:
    text = text.lower()
    text = text.replace(".", "").replace("+", " plus").replace("&", " and ")
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-")

def build_models():
    models = []
    for m in sorted(MODELS, key=lambda x: x["rank"]):
        make, model = m["make"], m["model"]
        make_slug, model_slug = slugify(make), slugify(model)
        freight = FREIGHT_PDI[make]
        country = m["country"]
        is_canadian = country == "Canada"
        fta = country in FTA_COUNTRIES
        trims = []
        for trim_name, msrp, rng, kwh in m["trims"]:
            trims.append({
                "trim_name": trim_name,
                "msrp_cad": msrp,
                "freight_pdi_cad": freight,
                "drivetrain": m["drivetrain"],
                "assembly_country": country,
                "is_canadian_built": is_canadian,
                "fta_eligible": fta,
                "range_km": rng,
                "battery_kwh": kwh,
            })
        models.append({
            "make": make,
            "model": model,
            "slug": f"{make_slug}/{model_slug}",
            "make_slug": make_slug,
            "model_slug": model_slug,
            "title": f"{make} {model}",
            "drivetrain": m["drivetrain"],
            "assembly_country": country,
            "freight_pdi_cad": freight,
            "is_canadian_built": is_canadian,
            "fta_eligible": fta,
            "rank": m["rank"],
            "trims": trims,
        })
    return models

def build_comparisons(models_by_slug):
    comps = []
    for a, b in COMPARISON_PAIRS:
        if a not in models_by_slug or b not in models_by_slug:
            continue  # model truncated away by MAX_MODEL_PAGES
        ma, mb = models_by_slug[a], models_by_slug[b]
        slug = f"{ma['make_slug']}-{ma['model_slug']}-vs-{mb['make_slug']}-{mb['model_slug']}"
        comps.append({
            "slug": slug,
            "title": f"{ma['title']} vs {mb['title']}",
            "model_a": a,
            "model_b": b,
        })
    return comps

# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------

def validate(models, provinces, comparisons, truncated=False):
    errors = []

    def err(msg):
        errors.append(msg)

    if len(provinces) != 13:
        err(f"provinces: expected 13, got {len(provinces)}")
    if not truncated and len(comparisons) != 40:
        err(f"comparisons: expected 40, got {len(comparisons)}")

    total_trims = sum(len(m["trims"]) for m in models)
    if not truncated and not (120 <= total_trims <= 400):
        err(f"total trims out of expected band: {total_trims}")

    for m in models:
        for t in m["trims"]:
            if not (2000 <= t["freight_pdi_cad"] <= 2600):
                err(f"{m['slug']} {t['trim_name']}: freight {t['freight_pdi_cad']} outside 2000-2600")
            if t["drivetrain"] not in ("BEV", "PHEV"):
                err(f"{m['slug']} {t['trim_name']}: bad drivetrain")
            if t["fta_eligible"] != (t["assembly_country"] in FTA_COUNTRIES):
                err(f"{m['slug']} {t['trim_name']}: fta flag inconsistent")
            if t["is_canadian_built"] != (t["assembly_country"] == "Canada"):
                err(f"{m['slug']} {t['trim_name']}: canadian flag inconsistent")

    slugs = {m["slug"] for m in models}
    if not truncated:
        required = [
            "chevrolet/equinox-ev", "chevrolet/blazer-ev", "tesla/model-3", "tesla/model-y",
            "hyundai/ioniq-5", "hyundai/ioniq-6", "hyundai/kona-electric", "hyundai/tucson-phev",
            "kia/ev6", "kia/ev9", "kia/niro-ev", "kia/sportage-phev", "ford/mustang-mach-e",
            "ford/f-150-lightning", "volkswagen/id4", "volkswagen/id-buzz", "nissan/leaf",
            "nissan/ariya", "toyota/bz4x", "toyota/rav4-phev", "toyota/prius-phev",
            "mitsubishi/outlander-phev", "dodge/charger-daytona-ev", "chrysler/pacifica-phev",
            "volvo/ex30", "polestar/polestar-2", "honda/prologue", "subaru/solterra",
            "mazda/cx-90-phev", "byd/atto-3",
        ]
        for r in required:
            if r not in slugs:
                err(f"required model missing: {r}")

    if not truncated:
        # Edge case: base trim that crosses $50,000 once Freight & PDI is added
        edge = [t for m in models for t in m["trims"]
                if t["msrp_cad"] <= 50000 < t["msrp_cad"] + t["freight_pdi_cad"] and not t["is_canadian_built"]]
        if not edge:
            err("no trim found that crosses the $50,000 cap only after Freight & PDI")

        # Edge case: Canadian-built model above $50,000 (cap-exempt)
        ca_over = [t for m in models for t in m["trims"] if t["is_canadian_built"] and t["msrp_cad"] + t["freight_pdi_cad"] > 50000]
        if not ca_over:
            err("no Canadian-built trim above $50,000 found")

        # Edge case: non-FTA (China) EV under $50,000
        china_under = [t for m in models for t in m["trims"] if not t["fta_eligible"] and t["msrp_cad"] + t["freight_pdi_cad"] <= 50000]
        if not china_under:
            err("no non-FTA trim under $50,000 found")

    # Slug hygiene: lowercase, no ALL-CAPS codes
    for m in models:
        if m["slug"] != m["slug"].lower() or "--" in m["slug"]:
            err(f"bad slug: {m['slug']}")

    # Comparison slugs reference real models and are unique
    seen = set()
    for c in comparisons:
        if c["model_a"] not in slugs or c["model_b"] not in slugs:
            err(f"comparison references unknown model: {c['slug']}")
        if c["slug"] in seen:
            err(f"duplicate comparison slug: {c['slug']}")
        seen.add(c["slug"])

    return errors

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main():
    os.makedirs(DATA_DIR, exist_ok=True)

    models = build_models()
    max_pages = os.environ.get("MAX_MODEL_PAGES")
    truncated = False
    if max_pages:
        n = int(max_pages)
        print(f"MAX_MODEL_PAGES={n}: truncating model catalogue to {n} nameplates")
        models = models[:n]
        truncated = True

    models_by_slug = {m["slug"]: m for m in models}
    comparisons = build_comparisons(models_by_slug)
    provinces = PROVINCES

    errors = validate(models, provinces, comparisons, truncated=truncated)
    if errors:
        for e in errors:
            print(f"VALIDATION ERROR: {e}", file=sys.stderr)
        sys.exit(1)

    evap = {"generated": TODAY, "program": "Transport Canada EVAP (iZEV)", "models": models}
    prov = {"generated": TODAY, "provinces": provinces}
    comp = {"generated": TODAY, "comparisons": comparisons}

    for name, payload in [("evap-models.json", evap), ("provinces.json", prov), ("comparisons.json", comp)]:
        path = os.path.join(DATA_DIR, name)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
            f.write("\n")
        print(f"wrote {path}")

    n_trims = sum(len(m["trims"]) for m in models)
    print(f"OK: {len(models)} nameplates, {n_trims} trims, {len(provinces)} provinces/territories, {len(comparisons)} comparisons")

if __name__ == "__main__":
    main()
