/**
 * Adds the 10 park areas the earlier designation scripts missed because NPS
 * words their type differently ("National Monument & Preserve", "National
 * River & Recreation Area"). See docs/v2.2-plan.md, "More park areas".
 *
 * Each is saved under the plain type name, because app versions up to 2.1
 * match the designation exactly and would leave them off the map and Explore.
 * Text, coordinates, and photos are from the NPS API on Dec 27, 2026.
 *
 * No flags = prints the SQL and what's there now, and writes nothing.
 * Run from apps/web:
 *   node --env-file=.env.local scripts/add-missed-park-areas.mjs [--apply]
 */
import { neon } from '@neondatabase/serverless';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL not set');
const sql = neon(process.env.DATABASE_URL);

const CODES = ['crmo', 'orca', 'ania', 'fomc', 'jela', 'sari', 'biso', 'miss', 'timu', 'sacr'];

const INSERT = `INSERT INTO parks
  (park_code, name, states, designation, is_national_park, latitude, longitude, image_url, description)
VALUES
  ('crmo', 'Craters of the Moon National Monument & Preserve', 'ID', 'National Monument', false, '43.20345611', '-113.4791609',
   'https://www.nps.gov/common/uploads/structured_data/B12C4D19-0A4E-52EC-8CE6D0D975978393.jpg',
   'Craters of the Moon is a vast ocean of lava flows with scattered islands of cinder cones and sagebrush. We invite you to explore this "weird and scenic landscape" where yesterday''s volcanic events are likely to continue tomorrow.'),
  ('orca', 'Oregon Caves National Monument & Preserve', 'OR', 'National Monument', false, '42.10319143', '-123.4018586',
   'https://www.nps.gov/common/uploads/structured_data/3C8507A5-1DD8-B71B-0B921718CA5479A5.jpg',
   'Deep within the Siskiyou Mountains are dark, twisting passages that await your discovery. Eons of acidic water seeping into marble rock created and decorated the wondrous “Marble Halls of Oregon.” Join a tour, get a taste of what caving is all about, and explore a mountain from the inside and out!'),
  ('ania', 'Aniakchak National Monument & Preserve', 'AK', 'National Monument', false, '56.85317675', '-157.5544362',
   'https://www.nps.gov/common/uploads/structured_data/3C7A78AD-1DD8-B71B-0BF20886BAA0C0DA.jpg',
   'Given its remote location and challenging weather conditions, Aniakchak is one of the most wild and least visited places in the National Park System. This landscape is a vibrant reminder of Alaska''s location in the volcanically active "Ring of Fire," as it is home to an impressive six mile (10 km) wide, 2,500 ft (762 m) deep caldera formed during a massive volcanic eruption 3,500 years ago.'),
  ('fomc', 'Fort McHenry National Monument and Historic Shrine', 'MD', 'National Monument', false, '39.26395314', '-76.58044165',
   'https://www.nps.gov/common/uploads/structured_data/6A3FE8B6-B5BB-8C96-907CC3EF8C1CBC51.jpg',
   'by the dawn''s early light, a large red, white and blue banner? Whose broad stripes and bright stars... were so gallantly streaming...over Fort McHenry! The valiant defense of the fort during the Battle of Baltimore on September 13-14, 1814 inspired Francis Scott Key to write the words that became the U.S. national anthem. The fort''s history holds many other stories too, from the Civil War to WWII.'),
  ('jela', 'Jean Lafitte National Historical Park and Preserve', 'LA', 'National Historical Park', false, '29.81739855', '-90.1402241',
   'https://www.nps.gov/common/uploads/structured_data/3C845D16-1DD8-B71B-0B04181AABF4F0C1.jpg',
   'In Jean Lafitte''s day, silver and gold filled a pirate''s treasure chest, but today''s treasures are people, places, and memories. Discover New Orleans’ rich cultural mix. Learn Cajun traditions from people who live them. Watch an alligator bask on a bayou’s bank. Walk in the footsteps of the men who fought at 1815’s Battle of New Orleans. Follow the link to discover the treasure of Jean Lafitte.'),
  ('sari', 'Salt River Bay National Historical Park and Ecological Preserve', 'VI', 'National Historical Park', false, '17.77908602', '-64.75519348',
   'https://www.nps.gov/common/uploads/structured_data/D0B758DC-1DD8-B71B-0B463C640F211F0A.jpg',
   'Salt River Bay National Historical Park and Ecological Preserve uniquely documents the human and natural Caribbean world from the earliest indigenous settlements in the central Caribbean to their clash with seven different colonial European powers to the present day.'),
  ('biso', 'Big South Fork National River & Recreation Area', 'KY,TN', 'National Recreation Area', false, '36.5348388', '-84.66506688',
   'https://www.nps.gov/common/uploads/structured_data/3C793E18-1DD8-B71B-0B815C3EA6EF7F23.jpg',
   'Encompassing 125,000 acres of the Cumberland Plateau, Big South Fork National River and Recreation Area protects the free-flowing Big South Fork of the Cumberland River and its tributaries. The area boasts miles of scenic gorges and sandstone bluffs, is rich with natural and historic features and has been developed to provide visitors with a wide range of outdoor recreational activities.'),
  ('miss', 'Mississippi National River & Recreation Area', 'MN', 'National Recreation Area', false, '44.942487', '-93.098712',
   'https://www.nps.gov/common/uploads/structured_data/3C7CDBEB-1DD8-B71B-0BA93C0F0BE1C5FB.jpg',
   'In the middle of a bustling urban setting, this 72 mile river park offers quiet stretches for fishing, boating and canoeing, birdwatching, bicycling, and hiking. And there are plenty of visitor centers and trails that highlight the fascinating human history of the Mississippi River. This a great place to start your exploration of this important river.'),
  ('timu', 'Timucuan Ecological & Historic Preserve', 'FL', 'National Preserve', false, '30.47251894', '-81.49950104',
   'https://www.nps.gov/common/uploads/structured_data/3C7B4D58-1DD8-B71B-0B40B94C4363CBFB.jpg',
   'Visit one of the last unspoiled coastal wetlands on the Atlantic Coast. Discover 6,000 years of human history and experience the beauty of salt marshes, coastal dunes, and hardwood hammocks. The Timucuan Preserve includes Fort Caroline and Kingsley Plantation.'),
  ('sacr', 'Saint Croix Island International Historic Site', 'ME', 'National Historic Site', false, '45.12858838', '-67.13363651',
   'https://www.nps.gov/common/uploads/structured_data/3C7B31B6-1DD8-B71B-0BC1CE33970A8EAD.jpg',
   'The winter of 1604-1605 on Saint Croix Island was a cruel one for Pierre Dugua''s French expedition. Iced in by freezing temperatures and cut off from fresh water and game, 35 of 79 men died. As spring arrived and native people traded game for bread, the health of those remaining improved. Although the expedition moved on by summer, the beginning of French presence in North America had begun.')
ON CONFLICT (park_code) DO NOTHING
RETURNING park_code, name, designation`;

const count = async () => (await sql`SELECT count(*)::int AS n FROM parks`)[0].n;
const present = await sql`SELECT park_code, name FROM parks WHERE park_code = ANY(${CODES})`;
console.log(`Parks now: ${await count()}. Of these ${CODES.length}, already there: ${present.length}`);

if (process.argv.includes('--apply')) {
  const added = await sql.query(INSERT);
  console.table(added);
  console.log(`Added ${added.length}. Parks now: ${await count()}`);
} else {
  await sql.query(`EXPLAIN ${INSERT}`); // checks the SQL without running it
  console.log(`\n${INSERT};\n\nSQL is valid. Nothing written; add --apply to run it.`);
}
