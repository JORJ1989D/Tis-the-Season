// Generates data/scenes.json. Each entry is a real, publicly known holiday light display.
// Details are "inspired by" public descriptions; verified=false means layout is stylized, not surveyed.
import { writeFileSync } from 'node:fs';

// name | place | country | archetype | palette | note
const rows = `
Rockefeller Center Christmas Tree|New York, NY|USA|tree|warm|Giant Norway spruce with tens of thousands of LEDs beside the skating rink
Dyker Heights Christmas Lights|Brooklyn, NY|USA|street|multi|Block-long mansion displays with giant nutcrackers and animated figures
Bryant Park Winter Village|New York, NY|USA|market|warm|Ice rink ringed by holiday shops under a lit tree
Lightscape Brooklyn Botanic Garden|Brooklyn, NY|USA|garden|cool|Illuminated garden trail with light tunnels
Longwood Gardens Christmas|Kennett Square, PA|USA|garden|warm|Conservatory and outdoor tree displays
Lightscape Chicago Botanic Garden|Glencoe, IL|USA|garden|cool|Mile-long lit trail around the lake
Lincoln Park ZooLights|Chicago, IL|USA|zoo|multi|Free zoo festival of lights
Christkindlmarket Chicago|Chicago, IL|USA|market|warm|German-style market at Daley Plaza
Magnificent Mile Lights Festival|Chicago, IL|USA|street|warm|Michigan Avenue tree-lighting parade route
Denver City and County Building Lights|Denver, CO|USA|tower|multi|Civic building covered in multicolor lights
Denver Zoo Lights|Denver, CO|USA|zoo|multi|Zoo trails with animal-shaped light sculptures
Phoenix Zoo Lights|Phoenix, AZ|USA|zoo|multi|Desert zoo light festival
Houston Zoo Lights|Houston, TX|USA|zoo|multi|Zoo festival with light tunnels
Busch Gardens Christmas Town|Williamsburg, VA|USA|village|warm|European-themed park with millions of lights
Dollywood Smoky Mountain Christmas|Pigeon Forge, TN|USA|village|warm|Mountain park with massive light displays
Gaylord Opryland Christmas|Nashville, TN|USA|garden|warm|Indoor atrium gardens with lights and ice sculptures
Silver Dollar City Old Time Christmas|Branson, MO|USA|village|warm|Millions of lights on an 1880s-style village
Rock City Garden of Lights|Lookout Mountain, GA|USA|garden|multi|Cliffside garden trail with lights
Callaway Gardens Fantasy in Lights|Pine Mountain, GA|USA|drive|multi|Drive-through and walking light show
Magical Nights of Lights|Lake Lanier, GA|USA|drive|multi|Large drive-through light show
Las Vegas Motor Speedway Glittering Lights|Las Vegas, NV|USA|drive|multi|Speedway drive-through display
Country Club Plaza Lights|Kansas City, MO|USA|street|multi|Spanish-style plaza outlined in lights since 1925
Temple Square Christmas Lights|Salt Lake City, UT|USA|square|warm|Hundreds of thousands of lights on a historic square
Seattle Center Winterfest|Seattle, WA|USA|square|cool|Space Needle skyline with holiday lights and a train
Peacock Lane|Portland, OR|USA|street|multi|Single-block neighborhood where every house decorates
Oregon Zoo ZooLights|Portland, OR|USA|zoo|multi|Zoo light festival
Solvang Julefest|Solvang, CA|USA|village|warm|Danish-style village with holiday lights
Balboa Park December Nights|San Diego, CA|USA|garden|warm|Museum plaza with lights and caroling
Griffith Park Light Festival|Los Angeles, CA|USA|drive|multi|Long-running drive-through light show
Christmas Tree Lane Altadena|Altadena, CA|USA|street|warm|Mile of historic deodar cedars strung with lights
Christmas Tree Lane Fresno|Fresno, CA|USA|street|multi|Two-block tree-lined residential display
Winter Wonderland Hyde Park|London|UK|market|multi|Large park fair with rides and markets
Trafalgar Square Christmas Tree|London|UK|tree|warm|Norwegian spruce gifted yearly to London
Regent Street Christmas Lights|London|UK|street|multi|Overhead light installations above the shopping street
Oxford Street Christmas Lights|London|UK|street|multi|Long canopy of lights over a shopping street
Christmas at Kew|London|UK|garden|multi|Illuminated trail through botanical gardens
Blenheim Palace Illuminated|Woodstock|UK|castle|cool|Palace grounds with light trail
Edinburgh Christmas|Edinburgh|UK|market|warm|Market and fair beneath the castle
Christkindelsmärik Strasbourg|Strasbourg|France|market|warm|Oldest German-speaking style Christmas market around the cathedral
Nuremberg Christkindlesmarkt|Nuremberg|Germany|market|warm|Famous market on the Hauptmarkt
Cologne Cathedral Christmas Market|Cologne|Germany|market|warm|Market in the shadow of the cathedral
Dresden Striezelmarkt|Dresden|Germany|market|warm|One of Germany's oldest Christmas markets
Munich Marienplatz Christmas Market|Munich|Germany|market|warm|Market in front of the New Town Hall
Vienna Christkindlmarkt Rathausplatz|Vienna|Austria|market|warm|Market in front of the City Hall
Salzburg Christkindlmarkt|Salzburg|Austria|market|warm|Market on Domplatz under the fortress
Prague Old Town Square Market|Prague|Czechia|market|warm|Market beside the Astronomical Clock
Tivoli Gardens Christmas|Copenhagen|Denmark|garden|warm|Amusement garden with lit lake and lanterns
Liseberg Jul|Gothenburg|Sweden|village|multi|Amusement park Christmas with millions of lights
Skansen Christmas Market|Stockholm|Sweden|village|warm|Open-air museum market
Tallinn Old Town Christmas Market|Tallinn|Estonia|market|warm|Medieval town square with tree
Riga Christmas Market|Riga|Latvia|market|warm|Home of the claimed first Christmas tree
Montreux Christmas Market|Montreux|Switzerland|market|cool|Lakeside market on Lake Geneva
Zurich Lucy Lights|Zurich|Switzerland|street|cool|Bahnhofstrasse chandelier-style lights
Champs-Élysées Christmas Lights|Paris|France|street|cool|Avenue lit with thousands of lights
Galeries Lafayette Christmas Tree|Paris|France|tower|multi|Huge indoor tree under a stained-glass dome
Fête des Lumières|Lyon|France|square|multi|Citywide projection and light festival
Brussels Winter Wonders|Brussels|Belgium|market|multi|Market with a light show at the Grand Place
Bruges Christmas Market|Bruges|Belgium|market|warm|Canal city market and ice rink
Amsterdam Light Festival|Amsterdam|Netherlands|water|multi|Canal-side light artworks
Gubbio Christmas Tree|Gubbio|Italy|tower|multi|Mountainside tree among the largest in the world
Vigo Christmas Lights|Vigo|Spain|street|multi|City known for huge light installations
Lisbon Christmas Lights|Lisbon|Portugal|square|warm|Praça do Comércio and downtown lighting
Cavalcade of Lights Toronto|Toronto|Canada|square|multi|Nathan Phillips Square tree and rink
Niagara Falls Winter Festival of Lights|Niagara Falls|Canada|garden|multi|Lights and the lit falls
VanDusen Festival of Lights|Vancouver|Canada|garden|multi|Botanical garden light festival
Calgary Zoolights|Calgary|Canada|zoo|multi|Zoo light festival
Quebec City Old Town Christmas|Quebec City|Canada|village|warm|Walled old town with a lit Château Frontenac
Marunouchi Illumination|Tokyo|Japan|street|warm|Champagne-gold lights along Naka-dori
Roppongi Hills Christmas|Tokyo|Japan|square|cool|Keyakizaka illumination
Nabana no Sato Illumination|Kuwana|Japan|garden|multi|Famous tunnel of lights and giant displays
Huis Ten Bosch Illumination|Sasebo|Japan|village|multi|Dutch-themed park with giant light show
Orchard Road Christmas Lights|Singapore|Singapore|street|multi|Annual Christmas street light-up
Hong Kong Harbour Christmas|Hong Kong|China|water|multi|Skyline light displays over Victoria Harbour
Martin Place Christmas Tree|Sydney|Australia|tree|warm|Giant tree in Sydney CBD
Zócalo Christmas Mexico City|Mexico City|Mexico|square|multi|Giant plaza with tree and ice rink
Rio Christmas Tree|Rio de Janeiro|Brazil|water|multi|Floating tree on Rodrigo de Freitas lagoon
Bethlehem Manger Square|Bethlehem|Palestine|square|warm|Square with tree and market near the Nativity church
Gaylord Palms ICE|Kissimmee, FL|USA|garden|cool|Ice sculpture and lights
Winterfest Boat Parade|Fort Lauderdale, FL|USA|water|multi|Decorated boats on the Intracoastal Waterway
Christmas on the River San Antonio|San Antonio, TX|USA|water|multi|Riverwalk lights and boat parade
Christmas in the Park San Jose|San Jose, CA|USA|square|multi|Downtown park display
Hershey Sweet Lights|Hershey, PA|USA|drive|multi|Park drive-through lights
Boston Common Tree Lighting|Boston, MA|USA|square|warm|Historic park with a lit tree
Faneuil Hall Holiday Lights|Boston, MA|USA|street|warm|Marketplace lit for holidays
Christmas at Biltmore|Asheville, NC|USA|castle|warm|Historic mansion with candlelit and lit grounds
Charleston Holiday Festival of Lights|Charleston, SC|USA|garden|multi|Large drive and walk display
Oglebay Festival of Lights|Wheeling, WV|USA|drive|multi|Large drive-through resort display
Magic of Lights Jones Beach|Wantagh, NY|USA|drive|multi|Beachfront drive display
Frankenmuth Bronner's Christmas|Frankenmuth, MI|USA|village|warm|Town known for Christmas year-round
Santa Claus Village Rovaniemi|Rovaniemi|Finland|village|cool|Arctic Circle village and aurora
Harbin Ice and Snow World|Harbin|China|tower|multi|Ice-block buildings lit from within
Gardens by the Bay Christmas Wonderland|Singapore|Singapore|garden|multi|Supertree Grove with light shows
Hakodate Christmas Fantasy|Hakodate|Japan|water|warm|Waterfront tree and warehouse district
Berlin Gendarmenmarkt Christmas Market|Berlin|Germany|market|warm|Market between two cathedrals
Budapest Advent Basilica|Budapest|Hungary|market|warm|Market with a lit basilica facade projection
Krakow Main Square Christmas Market|Krakow|Poland|market|warm|Market on Europe's largest medieval square
Bratislava Christmas Market|Bratislava|Slovakia|market|warm|Old town market
Vilnius Christmas Tree|Vilnius|Lithuania|tree|cool|Cathedral Square tree and market
Helsinki Senate Square Tree|Helsinki|Finland|tree|cool|Tree and market in front of the cathedral
Oslo Karl Johans gate Lights|Oslo|Norway|street|warm|Main street lit between palace and station
`.trim().split('\n');

const regions = { USA:'North America', Canada:'North America', Mexico:'North America', UK:'Europe', France:'Europe', Germany:'Europe', Austria:'Europe', Czechia:'Europe', Denmark:'Europe', Sweden:'Europe', Estonia:'Europe', Latvia:'Europe', Switzerland:'Europe', Belgium:'Europe', Netherlands:'Europe', Italy:'Europe', Spain:'Europe', Portugal:'Europe', Finland:'Europe', Hungary:'Europe', Poland:'Europe', Slovakia:'Europe', Lithuania:'Europe', Norway:'Europe', Japan:'Asia', Singapore:'Asia', China:'Asia', 'South Korea':'Asia', Palestine:'Asia', Australia:'Oceania', 'South Africa':'Africa', Brazil:'South America', Argentina:'South America' };

const COORDS = { // approximate [latitude, longitude] of each place, used to compute that location's night sky
  'New York, NY': [40.71, -74.0], 'Brooklyn, NY': [40.65, -73.95], 'Kennett Square, PA': [39.85, -75.71], 'Glencoe, IL': [42.14, -87.76], 'Chicago, IL': [41.88, -87.63], 'Denver, CO': [39.74, -104.99], 'Phoenix, AZ': [33.45, -112.07], 'Houston, TX': [29.76, -95.37], 'Williamsburg, VA': [37.27, -76.71], 'Pigeon Forge, TN': [35.79, -83.55], 'Nashville, TN': [36.16, -86.78], 'Branson, MO': [36.64, -93.22], 'Lookout Mountain, GA': [34.97, -85.34], 'Pine Mountain, GA': [32.84, -84.86], 'Lake Lanier, GA': [34.2, -83.95], 'Las Vegas, NV': [36.17, -115.14], 'Kansas City, MO': [39.1, -94.58], 'Salt Lake City, UT': [40.76, -111.89], 'Seattle, WA': [47.61, -122.33], 'Portland, OR': [45.52, -122.68], 'Solvang, CA': [34.6, -120.14], 'San Diego, CA': [32.72, -117.16], 'Los Angeles, CA': [34.05, -118.24], 'Altadena, CA': [34.19, -118.13], 'Fresno, CA': [36.74, -119.79],
  'London': [51.51, -0.13], 'Woodstock': [51.84, -1.36], 'Edinburgh': [55.95, -3.19], 'Strasbourg': [48.57, 7.75], 'Nuremberg': [49.45, 11.08], 'Cologne': [50.94, 6.96], 'Dresden': [51.05, 13.74], 'Munich': [48.14, 11.58], 'Vienna': [48.21, 16.37], 'Salzburg': [47.8, 13.04], 'Prague': [50.08, 14.42], 'Copenhagen': [55.68, 12.57], 'Gothenburg': [57.71, 11.97], 'Stockholm': [59.33, 18.07], 'Tallinn': [59.44, 24.75], 'Riga': [56.95, 24.11], 'Montreux': [46.43, 6.91], 'Zurich': [47.38, 8.54], 'Paris': [48.86, 2.35], 'Lyon': [45.76, 4.84], 'Brussels': [50.85, 4.35], 'Bruges': [51.21, 3.22], 'Amsterdam': [52.37, 4.9], 'Gubbio': [43.35, 12.58], 'Vigo': [42.24, -8.72], 'Lisbon': [38.72, -9.14],
  'Toronto': [43.65, -79.38], 'Niagara Falls': [43.09, -79.08], 'Vancouver': [49.28, -123.12], 'Calgary': [51.05, -114.07], 'Quebec City': [46.81, -71.21], 'Tokyo': [35.68, 139.69], 'Kuwana': [35.06, 136.68], 'Sasebo': [33.17, 129.72], 'Singapore': [1.35, 103.82], 'Hong Kong': [22.32, 114.17], 'Sydney': [-33.87, 151.21], 'Mexico City': [19.43, -99.13], 'Rio de Janeiro': [-22.91, -43.17], 'Bethlehem': [31.7, 35.2],
  'Kissimmee, FL': [28.29, -81.41], 'Fort Lauderdale, FL': [26.12, -80.14], 'San Antonio, TX': [29.42, -98.49], 'San Jose, CA': [37.34, -121.89], 'Hershey, PA': [40.29, -76.65], 'Boston, MA': [42.36, -71.06], 'Asheville, NC': [35.6, -82.55], 'Charleston, SC': [32.78, -79.93], 'Wheeling, WV': [40.06, -80.72], 'Wantagh, NY': [40.68, -73.51], 'Frankenmuth, MI': [43.33, -83.74],
  'Rovaniemi': [66.5, 25.73], 'Harbin': [45.8, 126.53], 'Hakodate': [41.77, 140.73], 'Berlin': [52.52, 13.4], 'Budapest': [47.5, 19.04], 'Krakow': [50.06, 19.94], 'Bratislava': [48.15, 17.11], 'Vilnius': [54.69, 25.28], 'Helsinki': [60.17, 24.94], 'Oslo': [59.91, 10.75] };
const slug = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const scenes = rows.map((r, i) => {
  const [name, place, country, archetype, palette, note] = r.split('|');
  return {
    id: slug(name), index: i + 1, name, place, country,
    region: regions[country] ?? 'Other', archetype, palette, note,
    basis: 'inspired-by', verified: false,
    sourceNote: 'Stylized recreation from public descriptions of the display; layout is not surveyed.',
    lat: COORDS[place][0], lon: COORDS[place][1],
    seed: 1000 + i * 7919,
    description: `${note}. A stylized ${archetype} recreation inspired by ${name} in ${place}.`,
    reference: 'https://en.wikipedia.org/w/index.php?search=' + encodeURIComponent(name + ' ' + place),
    carol: ['jingle-bells', 'we-wish', 'deck-the-halls'][i % 3],
    bpm: 108 + (i * 7) % 40,
    difficulty: 1 + Math.floor(i / 20),
    minigames: []
  };
});

// Assign 4+ distinct minigames per scene, rotated so mixes differ.
const pool = ['ornament-hunt','snowball-targets','light-sync','gift-delivery','wire-untangle','sled-run','cocoa-run','photo-quest','light-match','light-builder'];
scenes.forEach((s, i) => {
  const n = 4 + (i % 3 === 0 ? 1 : 0);
  const start = (i * 3) % pool.length;
  const set = [];
  for (let k = 0; set.length < n; k++) {
    const g = pool[(start + k * (i % 2 ? 3 : 1)) % pool.length];
    if (!set.includes(g)) set.push(g);
  }
  s.minigames = set;
});

if (scenes.length !== 100) { console.error('Expected 100 scenes, got', scenes.length); process.exit(1); }
if (new Set(scenes.map(s => s.id)).size !== 100) { console.error('Duplicate ids'); process.exit(1); }
// Featured default map (not part of the 100 world displays): placed first and shown on first launch.
scenes.unshift({
  id: 'kermit-tyree-farm', index: 101, name: "Kermit Tyree's Christmas Farm", place: 'Elkview, WV', country: 'USA', region: 'North America', archetype: 'farm', palette: 'multi',
  note: 'Family farm with more than 500,000 lights, a Santa handing out candy canes, a barn, garage and lit hillsides',
  basis: 'inspired-by', verified: false, sourceNote: 'Stylized recreation from public descriptions (500,000+ lights, farm setting, Santa with candy canes) and photos; layout is not surveyed.',
  lat: 38.48, lon: -81.47, seed: 424242, description: 'A family farm lit by hundreds of thousands of lights: a country lane of arches, a cozy house with Santa handing out candy canes, a glowing garage and barn, dozens of inflatables and lit hillsides. A stylized recreation inspired by Kermit Tyree\'s Christmas display in Elkview, WV.',
  reference: 'https://wvliving.com/let-there-be-light/', carol: 'jingle-bells', bpm: 112, difficulty: 1, minigames: ['ornament-hunt', 'snowball-targets', 'light-sync', 'gift-delivery', 'photo-quest', 'light-builder']
});
writeFileSync(new URL('../data/scenes.json', import.meta.url), JSON.stringify(scenes, null, 2));
console.log('wrote', scenes.length, 'scenes');
