// The parts of the stock list kept by hand. The rest comes from FinanceDatabase, which has
// few UAE companies (see scripts/stocks.mjs). One a line: ticker, name, and any other words
// that should find it. Checked 24 December 2026.

export const ABU_DHABI = `
IHC|International Holding Company
ADNOCGAS|ADNOC Gas
FAB|First Abu Dhabi Bank
ETISALAT|e& (Emirates Telecommunications Group)|eand etisalat
ADCB|Abu Dhabi Commercial Bank
ADNOCDRILL|ADNOC Drilling
ADIB|Abu Dhabi Islamic Bank
ALDAR|Aldar Properties
BOROUGE|Borouge
ALPHADHABI|Alpha Dhabi Holding
ADNOCLS|ADNOC Logistics & Services
MODON|Modon Holding
ADNOCDIST|ADNOC Distribution
ORDS|Ooredoo
PUREHEALTH|PureHealth Holding
MBME|MBME Group
2POINTZERO|Two Point Zero Group|2pointzero
RAKBANK|RAKBANK (National Bank of Ras Al Khaimah)
AMR|Americana Restaurants
NMDC|NMDC Group
PRESIGHT|Presight AI
FERTIGLB|Fertiglobe
AGILITY|Agility Global
SPACE42|Space42
SIB|Sharjah Islamic Bank
NMDCENR|NMDC Energy
NBF|National Bank of Fujairah
APEX|Apex Investment
LULU|Lulu Retail
ORAS|Orascom Construction
EMSTEEL|EMSTEEL Building Materials
BURJEEL|Burjeel Holdings
ADAVIATION|Abu Dhabi Aviation
BOS|Bank of Sharjah
ADNH|Abu Dhabi National Hotels
ALEFEDT|Alef Education
DANA|Dana Gas
NBQ|National Bank of Umm Al Quwain
INB|Invest Bank
UAB|United Arab Bank
ADNIC|Abu Dhabi National Insurance
EMOBILITY|Emirates Mobility Company
WAHA|Al Waha Capital
GHITHA|Ghitha Holding
ASM|Al Seer Marine
ADID|Abu Dhabi National Investment and Development
ICAP|Investcorp Capital
RAKPROP|RAK Properties
SAGA|Sagasse Investment
ESG|ESG Emirates Stallions Group
NCTH|National Corporation for Tourism and Hotels
AGTHIA|Agthia Group
ANAN|Anan Investment Holding
MAIR|MAIR Group
RAKCEC|RAK Ceramics
PHX|Phoenix Group
E7|E7 Group
INVICTUS|Invictus Investment
ADSB|Abu Dhabi Ship Building
GMPC|Gulf Medical Projects
ESHRAQ|Eshraq Investments
GIH|Gulf Investment House
CBI|Commercial Bank International
ALPHADATA|Alpha Data
ADNHC|ADNH Catering
PALMS|Palms Sports
JULPHAR|Julphar (Gulf Pharmaceutical Industries)
EIC|Emirates Insurance Company
SCIDC|Sharjah Cement and Industrial Development
MANAZEL|Manazel
DHAFRA|Al Dhafra Insurance
SUDATEL|Sudatel Telecom Group
ABNIC|Al Buhaira National Insurance
AWNIC|Al Wathba National Insurance
TKFL|Abu Dhabi National Takaful
EASYLEASE|Easy Lease
ALAIN|Al Ain Ahlia Insurance
GCEM|Gulf Cement
HAYAH|HAYAH Insurance
QIC|Umm Al Qaiwain General Investments
FH|Finance House
FBI|Fujairah Building Industries
RAKWCT|Ras Al Khaimah White Cement
KICO|Al Khaleej Investment
RPM|Response Plus Holding
FNF|Foodco National Foodstuff
RAKNIC|Ras Al Khaimah National Insurance
UNION|Union Insurance
SAWAEED|Sawaeed Holding
AFNIC|Al Fujairah National Insurance
HH|Hily Holding
FIDELITYUNITED|United Fidelity Insurance
RAPCO|RAPCO Investment
SICO|Sharjah Insurance
ARAM|ARAM Group
TNI|The National Investor
FCI|Fujairah Cement Industries
IH|Insurance House
OEIHC|Oman & Emirates Investment Holding
METHAQ|Methaq Takaful Insurance
AKIC|Al Khazna Al Alamiya Holding
`;

export const DUBAI = `
AIRARABIA|Air Arabia
AJMANBANK|Ajman Bank
ALANSARI|Al Ansari Financial Services
ALEC|ALEC Holdings
ALFIRDOUS|Al Firdous Holdings
ALSALAMSUDAN|Al Salam Bank Sudan
AMAN|Dubai Islamic Insurance & Reinsurance (AMAN)
AMANAT|Amanat Holdings
AMLAK|Amlak Finance
ARMX|Aramex
BHMCAPITAL|BHM Capital Financial Services
CBD|Commercial Bank of Dubai
DEWA|Dubai Electricity and Water Authority (DEWA)
DEYAAR|Deyaar Development
DFM|Dubai Financial Market
DIB|Dubai Islamic Bank
DIC|Dubai Investments
DIP|DIP Holding
DRC|Dubai Refreshment
DSI|Drake & Scull International
DTC|Dubai Taxi
DU|du (Emirates Integrated Telecommunications)
DUBAIRESI|Dubai Residential REIT
EIBANK|Emirates Investment Bank
EKTTITAB|Ekttitab Holding
EMAAR|Emaar Properties
EMAARDEV|Emaar Development
EMIRATESNBD|Emirates NBD|enbd
EMPOWER|Empower (Emirates Central Cooling Systems)
ERC|Emirates Refreshments
ETIHADENERGY|Etihad Energy Holding|gulf navigation
GFH|GFH Financial Group
ITHMR|Ithmaar Holding
MASQ|Mashreq
MAZAYA|Al Mazaya Holding
MKHZN|Agility Public Warehousing
NGI|National General Insurance
NIH|National International Holding
PARKIN|Parkin
SALAMA|Salama (Islamic Arab Insurance)
SALAM_BAH|Al Salam Bank
SALIK|Salik
SHUAA|Shuaa Capital
SPINNEYS|Spinneys
SUKOON|Sukoon Insurance
SUKOONTAKAFL|Sukoon Takaful
TAALEEM|Taaleem Holdings
TABREED|Tabreed (National Central Cooling)
TAKAFUL-EM|Takaful Emarat
TALABAT|Talabat
TECOM|TECOM Group
UFC|United Foods Company
UNIKAI|Unikai Foods
UNIONCOOP|Union Coop
UPP|Union Properties
WATANIA|Watania International Holding
`;

/** Funds on the Dubai market. */
export const DUBAI_ETFS = `
CHAE|Lunate S&P UAE UCITS ETF|chimera
CHAESHIN|Lunate S&P UAE Shariah ETF|chimera halal
`;

/** Other names people search for, by place and ticker. */
export const OTHER_WORDS: Record<string, string> = {
  "US GOOGL": "google youtube class a",
  "US GOOG": "google youtube class c",
  "US META": "facebook instagram whatsapp",
  "US KO": "coke",
  "US MSTR": "microstrategy bitcoin",
  "US QQQ": "nasdaq 100",
  "US GLD": "gold",
  "US SPUS": "halal shariah",
  "US SPSK": "halal shariah sharia",
  "US SPRE": "halal shariah",
  "US SPTE": "halal shariah sharia",
  "US SPWO": "halal shariah sharia",
  "US HLAL": "halal sharia",
  "US UMMA": "halal shariah sharia",
  "Saudi Arabia 2222": "aramco",
};

/** The US ETFs people hold most, which come first when several match. */
export const POPULAR_ETFS =
  "VOO SPY IVV SPYM VTI QQQ QQQM DIA VT VXUS VEA VWO VEU VGK VPL VUG VTV VIG VYM VYMI VIGI VO VB VBR VBK VV MGK MGC VOOG VOOV VGT VHT VFH VDE VNQ VNQI VPU VDC VCR VIS VAW VOX BND BNDX BSV BIV BLV VCIT VCSH VGSH VGIT VGLT VTIP IEFA IEMG IXUS ITOT IJH IJR IWM IWF IWD IWB IWV IVW IVE EFA EEM ACWI URTH EWJ EWZ EWY EWT EWG EWU EWC EWA INDA MCHI FXI KSA UAE QUAL MTUM USMV DGRO DVY HDV SOXX IYW IGV IBB ICLN AGG TLT IEF SHY SGOV SHV TIP LQD HYG EMB MUB IAU GLD GLDM SLV IBIT ETHA FBTC XLK XLF XLE XLV XLI XLY XLP XLU XLB XLRE XLC MDY SDY SPYG SPYV SPYD BIL XBI SCHD SCHB SCHX SCHG SCHV SCHA SCHF SCHE SCHH SCHZ RSP SPLV SPHD TQQQ SQQQ SSO UPRO NOBL BITO SOXL SPXL SMH GDX GDXJ MOAT ARKK ARKW ARKG JEPI JEPQ JPST QYLD BOTZ LIT URA COPX PAVE CIBR AVUV AVDV COWZ DFAC KWEB FTEC USO SPUS SPSK SPRE SPTE SPWO HLAL UMMA".split(
    " ",
  );
