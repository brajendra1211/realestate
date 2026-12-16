"""Generates the TYPE_SPECS block of src/lib/propertyTypeSpec.ts and mobile/lib/core/utils/property_type_spec.dart
from one description (the client's per-type field list PDF), so the two can never drift apart.
Run from the repo root: python tools/gen_type_specs.py"""
import io

O = lambda *p: [(v, l) for v, l in p]
OPT = {
 'BIZ_STATUS': O(('RUNNING','Running'), ('VACANT','Vacant'), ('UNDER_CONSTRUCTION','Under construction'), ('BARE_SHELL','Bare shell')),
 'PARK_TYPE': O(('COVERED','Covered'),('BASEMENT','Basement'),('OPEN','Open')),
 'PARK_BO': O(('BASEMENT','Basement'),('OPEN','Open')),
 'VIEW': O(('PARK','Park view'),('GOLF','Golf course view'),('CITY','City skyline view'),('POOL','Pool view'),('NONE','None')),
 'TITLE': O(('FREEHOLD','Freehold'),('LOAN_AVAILABLE','Bank loan available'),('LOAN_PENDING','Loan pending')),
 # Replaces the PDF's 'Construction status' (Ready / Under construction / Resale / Newly built); old values are mapped in
 # propertyStatusOf / cleanTypeDetails (src/lib/propertyTypeSpec.ts).
 'PROP_STATUS': O(('READY_TO_MOVE','Ready to move'),('UNDER_CONSTRUCTION','Under construction'),('NEW_LAUNCH','New launch')),
 'WATER': O(('MUNICIPAL','Municipal / authority'),('BOREWELL','Borewell'),('BOTH','Both')),
 'KITCHEN': O(('SEMI_FURNISHED','Semi-furnished'),('FURNISHED','Furnished'),('MODULAR','Modular kitchen')),
 'PANTRY': O(('COVERED','Covered'),('UNCOVERED','Uncovered')),
 'WASHROOM': O(('PRIVATE','Private'),('COMMON','Common')),
 'ENTRANCE': O(('SHUTTER','Rolling shutter'),('GLASS','Toughened glass front'),('BOTH','Both')),
 'FLOOR_LEVEL': O(('LOWER_GROUND','Lower ground (basement)'),('GROUND','Ground floor'),('FIRST','1st floor'),('UPPER','Food court / upper floor')),
 'FLOOR_LEVEL_WH': O(('LOWER_GROUND','Lower ground (basement)'),('GROUND','Ground floor'),('FIRST','1st floor'),('UPPER','Upper floor')),
 'POS_SHOP': O(('MAIN_ROAD','Main-road facing'),('CORNER','Corner shop (2 sides open)'),('INNER','Inner corridor shop / basement')),
 'POS_CAFE': O(('MAIN_ROAD','Main-road facing'),('CORNER','Corner (2 sides open)'),('PLAZA','Plaza / courtyard facing'),('MALL_UNIT','Indoor mall unit')),
 'TX_LEASE': O(('SALE','Sale'),('LEASE','Long-term lease')),
 'TX_RENT': O(('RENT','Rent'),('LEASE','Lease')),
 'TX_WH': O(('RENT','Rent'),('LEASE','Lease'),('SALE','Outright sale')),
 'LAND_TYPE': O(('RESIDENTIAL','Residential plot'),('COMMERCIAL','Commercial plot'),('INDUSTRIAL','Industrial plot'),('INSTITUTIONAL','Institutional land'),('AGRICULTURAL','Agricultural land')),
 'OWNERSHIP': O(('FREEHOLD','Freehold'),('LEASEHOLD','Leasehold (authority allotted)')),
 'TENURE': O(('11M','11 months'),('1Y','1 year'),('3Y','3 years'),('5Y','5 years'),('9Y','9 years'),('15Y','15 years'),('30Y','30 years'),('99Y','99 years')),
 'LAND_UNIT': O(('BIGHA','Bigha'),('ACRE','Acre')),
 # The area converter's units, labelled with the states that use them. Factors live in AREA_UNIT_SQFT (hand-written, outside the generated block).
 'AREA_UNIT': O(('SQFT','Sq. Ft. (Square Feet)'),('GAJ','Gaj (Sq. Yards)'),('SQM','Sq. Meters (sq.m)'),('ACRE','Acre'),('HECTARE','Hectare'),('GUNTHA','Guntha (MH / KA / TS)'),('CENT','Cent (KL / TN / KA)'),('GROUND','Ground (Tamil Nadu)'),('BIGHA_UP','Bigha (UP / MP Pucca)'),('BIGHA_WB','Bigha (WB / Bihar)'),('KANAL','Kanal (Punjab / HR)'),('MARLA','Marla (North India)'),('KATTHA','Kattha / Biswa')),
 'TENANTS': O(('STUDENTS','Students'),('PROFESSIONALS','Working professionals'),('BOTH','Both')),
 'MEAL': O(('BREAKFAST_DINNER','Breakfast + dinner'),('BREAKFAST_LUNCH_DINNER','Breakfast + lunch + dinner (3 times)')),
 'ROOMAC': O(('AC','AC'),('NON_AC','Non-AC')),
 'SHOP_TYPE': O(('MARKET','Market shop'),('COMPLEX','Society / commercial complex shop'),('MALL','Mall retail shop')),
 'SHOP_USE': O(('RETAIL','Retail / showroom'),('GROCERY','Grocery / pharmacy'),('SALON','Salon / clinic'),('BANK','Bank / ATM'),('OTHER','Other')),
 'WH_USE': O(('RETAIL','Retail / showroom'),('GROCERY','Grocery')),
 'SPACE': O(('FINE_DINE','Fine dine'),('CASUAL','Casual dine restaurant'),('LOUNGE_BAR','Lounge / bar'),('ROOFTOP','Rooftop / terrace dining')),
 'LOCTYPE': O(('HIGH_STREET','High-street market'),('PLAZA','Society commercial plaza / ground floor'),('MALL','Mall / food court'),('INDEPENDENT','Independent building')),
 'WH_FORMAT': O(('PEB','Pre-engineered building shed'),('RCC','RCC industrial godown'),('COLD','Cold storage / temperature-controlled'),('LOGISTICS','Logistics park'),('SHED','Covered shed')),
 'PLOT_FORMAT': O(('AUTHORITY','Authority sector commercial plot'),('HIGH_STREET','High-street market plot'),('MALL','Mall / complex plot'),('MIXED','Mixed-use commercial land')),
}
n = lambda k, l, u=None: ('n', k, l, u)
b = lambda k, l: ('b', k, l)
s = lambda k, l, o: ('s', k, l, o)
t = lambda k, l, ph=None: ('t', k, l, ph)
c = lambda k, l, m: ('c', k, l, m)
GAJ = n('areaGaj', 'Area in gaj (if not in sqft)', 'gaj')
AREA = [n('areaValue', 'Area as listed'), s('areaUnit', 'Area unit', 'AREA_UNIT')]
BELT = t('beltName', 'Belt name (sector / colony / village)')
SOC_AMEN = [b('liftAvailable','Lift available'), b('clubhouse','Clubhouse'), b('swimmingPool','Swimming pool'), b('gym','Gym'), b('park','Park / green belt'), b('security24x7','24x7 security'), b('gatedCommunity','Gated entry')]
MONEY = ['maintenanceCharges', 'securityDeposit']


def spec(type_, label, fields, extras, labels=None, required=None, furn=None, amen='HOME', maint=True):
    return dict(type=type_, label=label, fields=fields + (MONEY if maint else MONEY[1:]), extras=extras, labels=labels or {}, required=required or [], furn=furn, amen=amen)


SPECS = [
 spec('APARTMENT', 'Flat / apartment',
  ['societyName','bedrooms','bathrooms','areaSqft','carpetAreaSqft','floorNumber','totalFloors','furnishing','facingDirection'],
  [t('pinCode','Pin code','6-digit pin code'), c('balconies','Balconies',5), b('studyRoom','Study room'), b('servantRoom','Servant room'), b('topFloor','Top floor'), b('bankLoan','Bank loan available'), b('gasPipeline','Gas pipeline'),
   s('titleStatus','Bank loan / title','TITLE'), b('powerBackup','Power backup'), c('parkingSpaces','Car parking slots',3), s('parkingType','Car parking','PARK_BO'), s('viewType','View','VIEW')] + SOC_AMEN,
  labels={'societyName':'Society / tower name','totalFloors':'Total floors in the building','areaSqft':'Super built-up area (sqft)','floorNumber':'Floor number (ground = 0)',}, required=['bedrooms','areaSqft'], furn='LUXURY'),
 spec('BUILDER_FLOOR', 'Builder apartment',
  ['societyName','bedrooms','bathrooms','areaSqft','carpetAreaSqft','floorNumber','totalFloors','furnishing','facingDirection'],
  [t('pinCode','Pin code','6-digit pin code'), b('studyRoom','Study room'), b('servantRoom','Servant room'), c('balconies','Balconies',3), b('bankLoan','Bank loan available'), s('titleStatus','Bank loan / title','TITLE'),
   s('waterSupply','Water supply','WATER'), b('separateMeter','Separate electricity meter'), b('securityGuard','Security guard'), b('cctv','CCTV'), b('gasPipeline','Gas pipeline'),
   b('generator','Electricity generator'), b('security24x7','Security 24x7'), b('powerBackup','Power backup'), s('parkingType','Car parking','PARK_TYPE')],
  labels={'societyName':'Society / tower name','totalFloors':'Total floors in the building','areaSqft':'Flat built-up area (sqft)','floorNumber':'Floor number (ground = 0)'}, required=['bedrooms','areaSqft']),
 spec('INDEPENDENT_HOUSE', 'House',
  ['societyName','bedrooms','bathrooms','areaSqft','totalFloors','furnishing','facingDirection'],
  [t('pinCode','Pin code','6-digit pin code'), GAJ, s('kitchenType','Kitchen','KITCHEN'), b('bankLoan','Bank loan available'), s('titleStatus','Bank loan / title','TITLE'), s('constructionStatus','Construction status','CONSTRUCTION')],
  labels={'societyName':'Society / tower name','areaSqft':'Area (sqft)','totalFloors':'Total floors',}, required=['bedrooms','areaSqft'], maint=False),
 spec('VILLA', 'Villa',
  ['societyName','bedrooms','bathrooms','areaSqft','carpetAreaSqft','totalFloors','furnishing','facingDirection'],
  [t('pinCode','Pin code','6-digit pin code'), GAJ, b('studyRoom','Study room'), b('servantRoom','Servant room'), b('bankLoan','Bank loan available'), b('gasPipeline','Gas pipeline'), s('titleStatus','Bank loan / title','TITLE'),
   b('basement','Basement'), s('constructionStatus','Construction status','CONSTRUCTION'), b('clubhouse','Clubhouse'), b('swimmingPool','Swimming pool'), b('gym','Gym'), b('park','Park / green belt'),
   b('security24x7','24x7 security'), b('gatedCommunity','Gated entry'), b('powerBackup','Power backup'), s('waterSupply','Water supply','WATER'), s('parkingType','Car parking','PARK_TYPE')],
  labels={'societyName':'Society / tower name','areaSqft':'Built-up / super built-up area (sqft)','carpetAreaSqft':'Carpet area (sqft)','totalFloors':'Floors in the villa'}, required=['bedrooms','areaSqft']),
 spec('FARM_HOUSE', 'Farm house',
  ['societyName','areaSqft','carpetAreaSqft','bedrooms','bathrooms','furnishing','facingDirection'],
  [t('pinCode','Pin code','6-digit pin code'), GAJ, b('greenLawn','Open green park / lawn area'), b('studyRoom','Study room'), b('servantRoom','Servant room'), b('bankLoan','Bank loan available'), b('gasPipeline','Gas pipeline'),
   s('titleStatus','Bank loan / title','TITLE'), s('constructionStatus','Construction status','CONSTRUCTION'), b('security24x7','24x7 security'), b('powerBackup','Power backup'),
   s('waterSupply','Water supply','WATER'), s('parkingType','Car parking','PARK_TYPE'), b('swimmingPool','Swimming pool'), b('kidsPlayZone','Kids play zone'), n('parkingSpaces','Parking capacity (cars)')],
  labels={'societyName':'Society / tower name','areaSqft':'Super built-up area (sqft)'}, required=['bedrooms','areaSqft'], maint=False),
 spec('PENTHOUSE', 'Penthouse',
  ['societyName','bedrooms','bathrooms','areaSqft','carpetAreaSqft','furnishing','facingDirection'],
  [t('pinCode','Pin code','6-digit pin code'), b('studyRoom','Study room'), b('servantRoom','Servant room'), c('balconies','Balconies',5), b('bankLoan','Bank loan available'), b('gasPipeline','Gas pipeline'), s('titleStatus','Bank loan / title','TITLE'),
   b('openRoofTerrace','Open roof terrace'), b('privateTerrace','Private open roof terrace'), b('jacuzzi','Jacuzzi'), b('powerBackup','Power backup'), c('parkingSpaces','Car parking slots',3),
   s('parkingType','Car parking','PARK_BO'), s('viewType','View','VIEW')] + SOC_AMEN,
  labels={'societyName':'Society / tower name','areaSqft':'Size (sqft) / super built-up area'}, required=['bedrooms','areaSqft'], furn='LUXURY'),
 spec('DUPLEX', 'Duplex',
  ['societyName','bedrooms','bathrooms','areaSqft','carpetAreaSqft','totalFloors','furnishing','facingDirection'],
  [t('pinCode','Pin code','6-digit pin code'), b('studyRoom','Study room'), b('servantRoom','Servant room'), b('bankLoan','Bank loan available'), b('gasPipeline','Gas pipeline'), s('titleStatus','Bank loan / title','TITLE'), b('basement','Basement'),
   s('constructionStatus','Construction status','CONSTRUCTION'), b('powerBackup','Power backup'), s('parkingType','Car parking','PARK_TYPE')] + SOC_AMEN,
  labels={'societyName':'Society / tower name','areaSqft':'Size (sqft) / super built-up area','totalFloors':'Floor number'}, required=['bedrooms','areaSqft']),
 spec('PG', 'PG / co-living',
  ['societyName','pgSharing','pgGender','foodIncluded','floorNumber','totalFloors'],
  [s('washroomType','Washroom type','WASHROOM'), s('preferredTenants','Preferred tenants','TENANTS'), s('mealPlan','Meal plan','MEAL'),
   b('bed','Bed with mattress'), b('wardrobe','Personal almirah / wardrobe'), b('studyTable','Study table & chair'), s('roomType','Rooms','ROOMAC'), b('wifi','Wi-Fi / high-speed internet'),
   b('geyser','Geyser'), b('roWater','RO drinking water'), b('powerBackup','Power backup'), b('washingMachine','Washing machine'), s('parkingType','Car parking','PARK_BO')],
  labels={'totalFloors':'Total floors in the building','societyName':'Builder apartment / society name','floorNumber':'Floor number (ground = 0)'}, required=['pgGender','pgSharing'], amen='PG', maint=False),
 spec('PLOT', 'Plot / land',
  ['areaSqft','facingDirection'],
  [s('plotType','Land type','LAND_TYPE'), s('transactionType','Transaction type','TX_LEASE'), GAJ] + AREA + [b('boundaryWall','Boundary wall'), s('ownershipType','Ownership & approval','OWNERSHIP'),
   b('bankLoan','Bank loan available'), s('titleStatus','Bank loan / title','TITLE'), s('leaseTenure','Lease tenure','TENURE')],
  labels={'areaSqft':'Total plot area'}, required=['areaSqft'], amen='PLOT', maint=False),
 spec('LAND', 'Agricultural land',
  ['facingDirection'],
  [s('plotType','Land type','LAND_TYPE'), s('transactionType','Transaction type','TX_LEASE'), n('landBigha','Land area in bigha','bigha'), n('landAcre','Land area in acre','acre')] + AREA + [b('tubewell','Water source (tubewell)'),
   b('electricity','Electricity connection'), b('boundaryWall','Boundary wall'), s('ownershipType','Title & approval','OWNERSHIP'), b('bankLoan','Bank loan available'),
   s('titleStatus','Bank loan / title','TITLE'), b('leaseStatus','Lease status (on lease)'), s('leaseTenure','Lease tenure','TENURE')],
  labels={}, required=[], amen='PLOT', maint=False),
 spec('COMMERCIAL_PLOT', 'Commercial plot',
  ['areaSqft','facingDirection'],
  [s('plotFormat','Plot format','PLOT_FORMAT'), GAJ] + AREA + [b('boundaryWall','Boundary wall'), s('ownershipType','Title & approval','OWNERSHIP'), b('bankLoan','Bank loan available'),
   s('titleStatus','Bank loan / title','TITLE'), b('leaseStatus','Lease status (on lease)'), b('waterConnection','Water source'), s('transactionType','Transaction type','TX_LEASE'), s('leaseTenure','Lease tenure','TENURE')],
  labels={'societyName':'Sector / colony / village belt','areaSqft':'Total plot area'}, required=['areaSqft'], amen='PLOT', maint=False),
 spec('OFFICE', 'Office space',
  ['floorNumber','totalFloors','areaSqft','carpetAreaSqft','furnishing','facingDirection'],
  [c('cabins','Cabins',5), n('seats','Work stations'), c('directorCabins','Director cabins',3), c('managerCabins','Manager cabins',3), c('conferenceRooms','Conference rooms',3), c('meetingRooms','Meeting rooms',3),
   b('reception','Reception'), b('waitingArea','Waiting area'), s('pantryType','Pantry','PANTRY'), s('washroomType','Washrooms','WASHROOM'), b('powerBackup','Power backup'),
   b('security24x7','24x7 security'), b('cctv','CCTV'), b('ac','AC'), b('bankLoan','Bank loan available'), s('titleStatus','Bank loan / title','TITLE'), s('leaseTenure','Lease tenure','TENURE')],
  labels={'totalFloors':'Total floors in the building','areaSqft':'Super built-up area (sqft)','floorNumber':'Floor (1 to 8)'}, required=['areaSqft'], furn='COMMERCIAL', amen='COMMERCIAL'),
 spec('SHOP', 'Shop / showroom',
  ['societyName','areaSqft','furnishing','facingDirection'],
  [GAJ, s('shopType','Shop title','SHOP_TYPE'), s('floorLevel','Floor level','FLOOR_LEVEL'), s('position','Position','POS_SHOP'), s('entranceType','Entrance type','ENTRANCE'),
   s('washroomType','Washroom','WASHROOM'), b('waterConnection','Water connection'), b('commercialElectricity','Commercial electricity'), b('powerBackup','Power load & backup'),
   s('shopUse','Shop for use','SHOP_USE'), b('security24x7','24x7 security'), b('cctv','CCTV'), b('fireNoc','Fire NOC'), s('transactionType','Transaction type','TX_RENT'), s('leaseTenure','Lease tenure','TENURE')],
  labels={'societyName':'Belt name (sector / colony / village)','areaSqft':'Super built-up area'}, required=['areaSqft'], furn='COMMERCIAL', amen='COMMERCIAL'),
 spec('CAFE_RESTAURANT', 'Cafe / restaurant',
  ['areaSqft','carpetAreaSqft','furnishing','facingDirection'],
  [s('spaceFormat','Space format','SPACE'), s('locationType','Location type','LOCTYPE'), s('position','Position & visibility','POS_CAFE'), s('floorLevel','Floor level','FLOOR_LEVEL'),
   n('seatingAreaSqft','Seating area','sqft'), n('kitchenAreaSqft','Kitchen area','sqft'), n('chairs','Seating capacity: number of chairs'), n('tables','Number of tables'),
   b('outdoorSeating','Outdoor / open seating (courtyard, sit-out, balcony, rooftop)'), b('furniture','Furniture'), b('counter','Counter'), b('lighting','Lighting'), b('ac','AC installed'),
   s('titleStatus','Bank loan / title','TITLE'), s('entranceType','Entrance type','ENTRANCE'), s('washroomType','Washroom','WASHROOM'), b('commercialElectricity','Commercial electricity'),
   b('powerBackup','Power load & backup'), b('cctv','CCTV'), b('fireNoc','Fire NOC'), b('security24x7','24x7 security'), s('transactionType','Transaction type','TX_RENT'),
   b('waterConnection','Water supply'), t('customerParking','Parking (customer car / two-wheeler / valet)'), s('constructionStatus','Construction status','CONSTRUCTION'), s('leaseTenure','Lease tenure','TENURE')],
  labels={'areaSqft':'Super built-up area (sqft)'}, required=['areaSqft'], furn='COMMERCIAL', amen='COMMERCIAL'),
 spec('WAREHOUSE', 'Warehouse / godown',
  ['areaSqft','facingDirection'],
  [s('warehouseFormat','Warehouse format','WH_FORMAT'), GAJ] + AREA + [n('landAreaSqft','Total land area','sqft'), b('rollingShutter','Shutters / entry gates (rolling shutters)'), b('openParking','Open parking'),
   b('fireNoc','Fire NOC'), s('transactionType','Transaction type','TX_WH'), s('floorLevel','Floor level','FLOOR_LEVEL_WH'), s('position','Position','POS_SHOP'), b('washroom','Washroom'),
   b('waterConnection','Water connection'), b('commercialElectricity','Commercial electricity'), b('powerBackup','Power load & backup'), s('shopUse','For use','WH_USE'),
   b('security24x7','24x7 security'), b('cctv','CCTV'), b('officeCabin','Office cabin'), s('leaseTenure','Lease tenure','TENURE')],
  labels={'areaSqft':'Covered shed / built-up area'}, required=['areaSqft'], amen='COMMERCIAL', maint=False),
 # Hotels, hospitals, schools, PGs, petrol pumps, gyms ...: one type, the owner writes which business it is.
 spec('BUSINESS_SETUP', 'Business setup',
  ['societyName','areaSqft'],
  [t('businessType','Business type','e.g. Hotel, Hospital, School, PG, Petrol Pump, Gym...'), s('operationalStatus','Running / vacant status','BIZ_STATUS'),
   n('monthlyIncome','Monthly income / yield (₹)'), GAJ],
  labels={'societyName':'Property name','areaSqft':'Total area'}, required=['areaSqft'], amen='COMMERCIAL', maint=False),
]


# Property status (Buy and Sell): homes and commercial units, asked first among the extras.
STATUS_TYPES = {'APARTMENT', 'BUILDER_FLOOR', 'INDEPENDENT_HOUSE', 'VILLA', 'FARM_HOUSE', 'PENTHOUSE', 'DUPLEX', 'CAFE_RESTAURANT', 'OFFICE', 'SHOP'}
for _sp in SPECS:
    if _sp['type'] in STATUS_TYPES:
        _sp['extras'] = [s('propertyStatus', 'Property status', 'PROP_STATUS')] + [e for e in _sp['extras'] if e[1] != 'constructionStatus']


# Rent Out only: homes that can also be run as a PG or an Airbnb / short stay. Shown to renters on the listing, and
# hidden by the forms for Sell listings.
PG_AIRBNB_TYPES = {'APARTMENT', 'BUILDER_FLOOR', 'INDEPENDENT_HOUSE', 'VILLA', 'FARM_HOUSE', 'PENTHOUSE', 'DUPLEX'}
for _sp in SPECS:
    if _sp['type'] in PG_AIRBNB_TYPES:
        _sp['extras'] = [b('usableAsPg', 'Can also be used as PG'), b('usableAsAirbnb', 'Can also be used as Airbnb / short stay')] + _sp['extras']


def jq(x):
    return '"' + x.replace('\\', '\\\\').replace('"', '\\"') + '"'


def sq(x):
    return "'" + x.replace('\\', '\\\\').replace("'", "\\'").replace('$', '\\$') + "'"


def dart_name(name):
    return '_opt' + name.title().replace('_', '')


def emit_ts():
    out = []
    for name, lst in OPT.items():
        out.append(f'const OPT_{name}: Option[] = [' + ', '.join(f'{{ value: {jq(v)}, label: {jq(l)} }}' for v, l in lst) + '];')
    out.append('')
    out.append('const cnt = (key: string, label: string, max: number): ExtraField => ({ key, label, kind: "select", options: Array.from({ length: max }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })) });')
    out.append('const txt = (key: string, label: string, placeholder?: string): ExtraField => ({ key, label, kind: "text", placeholder });')
    out.append('')
    out.append("// Fields follow the client's per-type field list (tools/gen_type_specs.py generates this block and the Dart mirror).")
    out.append('export const TYPE_SPECS: Record<PropertyTypeKey, TypeSpec> = {')
    furn = {None: 'FURNISHED_HOME', 'LUXURY': 'FURNISHED_LUXURY', 'COMMERCIAL': 'FURNISHED_COMMERCIAL'}
    amen = {'HOME': 'HOME_AMENITIES', 'PG': 'PG_AMENITIES', 'PLOT': 'PLOT_AMENITIES', 'COMMERCIAL': 'COMMERCIAL_AMENITIES'}
    for sp in SPECS:
        out.append(f'  {sp["type"]}: {{')
        out.append(f'    type: {jq(sp["type"])},')
        out.append(f'    label: {jq(sp["label"])},')
        out.append('    fields: [' + ', '.join(jq(f) for f in sp['fields']) + '],')
        if sp['labels']:
            out.append('    labels: { ' + ', '.join(f'{k}: {jq(v)}' for k, v in sp['labels'].items()) + ' },')
        out.append('    required: [' + ', '.join(jq(f) for f in sp['required']) + '],')
        out.append(f'    furnishingOptions: {furn[sp["furn"]]},')
        out.append('    extras: [')
        for e in sp['extras']:
            k = e[0]
            if k == 'n':
                out.append(f'      num({jq(e[1])}, {jq(e[2])}' + (f', {jq(e[3])}' if e[3] else '') + '),')
            elif k == 'b':
                out.append(f'      yesNo({jq(e[1])}, {jq(e[2])}),')
            elif k == 's':
                out.append(f'      sel({jq(e[1])}, {jq(e[2])}, OPT_{e[3]}),')
            elif k == 't':
                out.append(f'      txt({jq(e[1])}, {jq(e[2])}' + (f', {jq(e[3])}' if e[3] else '') + '),')
            elif k == 'c':
                out.append(f'      cnt({jq(e[1])}, {jq(e[2])}, {e[3]}),')
        out.append('    ],')
        out.append(f'    amenityPattern: {amen[sp["amen"]]},')
        out.append('    otherRooms: false,')
        out.append('  },')
    out.append('  COMMERCIAL: {')
    out.append('    type: "COMMERCIAL",')
    out.append('    label: "Commercial",')
    out.append('    fields: ["commercialSubtype", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "societyName", "maintenanceCharges", "securityDeposit"],')
    out.append('    labels: { areaSqft: "Built-up area (sqft)" },')
    out.append('    required: ["commercialSubtype", "areaSqft"],')
    out.append('    furnishingOptions: FURNISHED_COMMERCIAL,')
    out.append('    extras: [],')
    out.append('    amenityPattern: COMMERCIAL_AMENITIES,')
    out.append('    otherRooms: false,')
    out.append('  },')
    out.append('};')
    return '\n'.join(out)


def emit_dart():
    out = []
    for name, lst in OPT.items():
        out.append(f'const {dart_name(name)} = [' + ', '.join(f'FieldOption({sq(v)}, {sq(l)})' for v, l in lst) + '];')
    out.append('')
    out.append("ExtraField _cnt(String key, String label, int max) => ExtraField(key, label, ExtraKind.select, options: [for (var i = 1; i <= max; i++) FieldOption('$i', '$i')]);")
    out.append("ExtraField _txt(String key, String label, [String? hint]) => ExtraField(key, label, ExtraKind.text, placeholder: hint);")
    out.append('')
    out.append("/// Fields follow the client's per-type field list (tools/gen_type_specs.py generates this block and the TypeScript mirror).")
    out.append('final Map<String, TypeSpec> typeSpecs = {')
    furn = {None: None, 'LUXURY': '_furnishedLuxury', 'COMMERCIAL': '_furnishedCommercial'}
    for sp in SPECS:
        out.append(f"  {sq(sp['type'])}: TypeSpec(")
        out.append(f"    type: {sq(sp['type'])},")
        out.append(f"    label: {sq(sp['label'])},")
        out.append('    fields: const [' + ', '.join(sq(f) for f in sp['fields']) + '],')
        if sp['labels']:
            out.append('    labels: const {' + ', '.join(f'{sq(k)}: {sq(v)}' for k, v in sp['labels'].items()) + '},')
        out.append('    required: const [' + ', '.join(sq(f) for f in sp['required']) + '],')
        if furn[sp['furn']]:
            out.append(f"    furnishingOptions: {furn[sp['furn']]},")
        out.append('    extras: [')
        for e in sp['extras']:
            k = e[0]
            if k == 'n':
                out.append(f'      _num({sq(e[1])}, {sq(e[2])}' + (f', unit: {sq(e[3])}' if e[3] else '') + '),')
            elif k == 'b':
                out.append(f'      _bool({sq(e[1])}, {sq(e[2])}),')
            elif k == 's':
                out.append(f'      _sel({sq(e[1])}, {sq(e[2])}, {dart_name(e[3])}),')
            elif k == 't':
                out.append(f'      _txt({sq(e[1])}, {sq(e[2])}' + (f', {sq(e[3])}' if e[3] else '') + '),')
            elif k == 'c':
                out.append(f'      _cnt({sq(e[1])}, {sq(e[2])}, {e[3]}),')
        out.append('    ],')
        out.append('  ),')
    out.append('};')
    return '\n'.join(out)


def splice(path, start_pat, end_pat, new):
    txt = io.open(path, encoding='utf-8', newline='').read()
    crlf = '\r\n' in txt
    txt = txt.replace('\r\n', '\n')
    i = txt.index(start_pat)
    j = txt.index(end_pat)
    txt = txt[:i] + new + '\n\n' + txt[j:]
    if crlf:
        txt = txt.replace('\n', '\r\n')
    io.open(path, 'w', encoding='utf-8', newline='').write(txt)


splice('src/lib/propertyTypeSpec.ts', 'const OPT_PARK_TYPE', 'export const ALL_STD_FIELDS', emit_ts())
splice('mobile/lib/core/utils/property_type_spec.dart', 'const _optParkType', '/// "Commercial" is a category', emit_dart())
print('ok')
