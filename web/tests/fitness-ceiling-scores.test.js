import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { resolveReactionDrills } from '../reaction-drills.js';
import { parseFitnessRatings, serializeFitnessRatings } from '../fitness-profile.js';
import { CURRENT_CATALOG_REVISION, fitnessRatingsForSelection, getWorkoutCatalog } from '../workout.js';
import { assertMinimumCoverage, buildAudit, coveragePolicy, dimensions, renderCoverageReport, renderScores } from '../../tools/generate-exercise-fitness-ceiling-scores.mjs';
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const catalogSource = read('../../StreetWorkout/Assets/exercises.json').replaceAll('\r\n', '\n');
const catalog = JSON.parse(catalogSource);
const assessment = JSON.parse(read('../../tools/ExerciseFitnessCeilingScores.json'));
const protocols = resolveReactionDrills(JSON.parse(read('../../StreetWorkout/Assets/reaction_drills.json')), catalog);
const context = { catalogRevision: assessment.catalogRevision,
  catalogSha256: createHash('sha256').update(catalogSource).digest('hex'), reactionProtocols: protocols };
const audit = () => buildAudit(catalog, assessment, context);
const profileFor = (document, id) => Object.values(document.profiles).find(p => p.exerciseIds.includes(id));

test('only revision 112 selects squats and sweeps as random reaction drills', () => {
  const ratings = parseFitnessRatings(JSON.parse(read('../../StreetWorkout/Assets/fitness_ratings.json')));
  const reaction = dimensions.indexOf('reactionTime');
  for (const id of [1754, 1755]) {
    const legacy = fitnessRatingsForSelection(ratings, 112);
    assert.deepEqual(legacy.get(id)[reaction], [1, 2, 3]);
    assert.equal(legacy.trainingCharacteristics.get(id)[reaction], true);
    for (const revision of [0, CURRENT_CATALOG_REVISION]) {
      const current = fitnessRatingsForSelection(ratings, revision);
      assert.deepEqual(current.get(id)[reaction], [1]);
      assert.equal(current.trainingCharacteristics.get(id)[reaction], false);
    }
  }
});
test('every exercise has an explicit conditional level set for all ten characteristics', () => {
  const { rows } = audit();
  assert.equal(rows.length, catalog.length);
  assert.deepEqual(rows.map(row => row.id), catalog.map(e => e.id).sort((a,b) => a-b));
  assert.ok(rows.every(row => row.reviewStatus === 'provisional-training-level-assessment'));
  assert.ok(rows.every(row => dimensions.every(d => Array.isArray(row[d]) && row[d].length > 0)));
  assert.equal(renderScores(rows), read('../../docs/catalog-audit/acsm-fitness-ceiling-scores.csv').replaceAll('\r\n','\n'));
});
test('palms and other actual adjustable-resistance actions support several strength and endurance levels', () => {
  const { rows } = audit();
  for (const id of [241,519,560,614,745,149,585,586,587]) {
    const row = rows.find(r => r.id === id);
    assert.deepEqual(row.muscularStrength, [1,2,3]);
    assert.deepEqual(row.muscularEndurance, [1,2,3]);
    assert.match(row.trainingConditions, /opposing force|sustained force/);
  }
  assert.deepEqual(rows.find(r => r.id === 115).muscularStrength, [2,3]);
  assert.deepEqual(rows.find(r => r.id === 518).cardiorespiratoryEndurance, [1]);
  assert.equal(rows.find(r => r.id === 518).trainingCharacteristics.cardiorespiratoryEndurance, false);
});
test('coverage counts selectable reviewed levels and deduplicates within each cell', () => {
  const { rows, summary } = audit();
  assert.equal(coveragePolicy.matching, 'explicit-trained-levels');
  assert.equal(coveragePolicy.minimumDistinctSessionMovements, 7);
  assert.deepEqual(coveragePolicy.levels, [1, 2, 3]);
  const selectable = getWorkoutCatalog(catalog, context.catalogRevision);
  const ratings = fitnessRatingsForSelection(
    parseFitnessRatings(JSON.parse(read('../../StreetWorkout/Assets/fitness_ratings.json'))), CURRENT_CATALOG_REVISION);
  assert.equal(rows.length, ratings.size);
  assert.equal(dimensions.length, 10);
  for (const [axis, d] of dimensions.entries()) for (const level of [1, 2, 3]) {
    assert.deepEqual(Object.keys(summary.coverage[d]), ['1', '2', '3']);
    const roots = selectable.filter(root => root.sequenceBlocks.length && root.sequenceBlocks.every(({ exerciseId }) =>
      ratings.trainingCharacteristics.get(exerciseId)[axis] && ratings.get(exerciseId)[axis].includes(level)));
    const expected = [...new Set(roots.map(root => root.sessionMovementId || root.id))].sort((a,b)=>a-b);
    assert.ok(expected.length >= 7, d + ' ' + level);
    assert.deepEqual(summary.coverage[d][level].sessionMovementIds, expected);
  }
  assert.equal(renderCoverageReport(summary), read('../../docs/catalog-audit/acsm-fitness-ceiling-gaps.md').replaceAll('\r\n','\n'));
});
test('continuous cues augment selection while preserving historical training evidence', () => {
  const source = JSON.parse(read('../../StreetWorkout/Assets/fitness_ratings.json'));
  const base = parseFitnessRatings(source);
  const carried = parseFitnessRatings(serializeFitnessRatings(base));
  const reaction = dimensions.indexOf('reactionTime');
  for (const id of [248, 341, 507, 647, 831, 954, 960]) {
    assert.deepEqual(base.get(id)[reaction], [1]);
    assert.equal(base.trainingCharacteristics.get(id)[reaction], false);
    assert.deepEqual(carried.withContinuousChoices.get(id)[reaction], [2,3]);
    assert.equal(carried.withContinuousChoices.trainingCharacteristics.get(id)[reaction], true);
  }
  const unimplemented = { ...context, reactionProtocols: new Map(protocols) };
  unimplemented.reactionProtocols.delete(831);
  assert.throws(() => buildAudit(catalog, assessment, unimplemented), /831 needs the reviewed continuous reaction protocol/);
});

test('current workout coverage satisfies every required minimum', () => {
  assert.doesNotThrow(() => assertMinimumCoverage(audit().summary));
});
test('the revision-111 workout pool retains its archived directional reaction coverage', () => {
  const catalogRevision = 111;
  const { summary } = buildAudit(catalog, { ...assessment, catalogRevision }, { ...context, catalogRevision });
  const reaction = summary.coverage.reactionTime;
  const arrows = [1745, 1746, 1747, 1748, 1749, 1750, 1751];
  assert.deepEqual(reaction[3].sessionMovementIds, [21, 144, 196, 266, 295, 612, 804]);
  assert.deepEqual(reaction[3].exerciseIds, arrows);
  // The new middle band includes both inhibition and two-way choice.
  assert.deepEqual(reaction[2].exerciseIds.filter(id => protocols.has(id)),
    [1605, 1615, 1625, 1635, 1645, ...arrows]);
  assert.equal(reaction[2].count, 36);
});
test('new IDs and changed catalog snapshots require deliberate reassessment', () => {
  assert.throws(() => buildAudit([...catalog,{...catalog[0],id:999999}], assessment, context), /Missing explicit assessments/);
  assert.throws(() => buildAudit(catalog, assessment,{...context,catalogSha256:'changed'}), /Catalog changed/);
});

test('profile contributor diagnostics distinguish precise evidence from trainable ranges', () => {
  const { profileContributorCoverage: diagnostic } = audit().summary;
  const coverage = diagnostic.coverage;
  assert.deepEqual(coverage.muscularStrength[2].exerciseIds.filter(id => id >= 1700), [
    1702, 1703, 1709, 1710, 1752, 1753, 1755, 1765, 1767, 1770, 1774, 1776,
    1778, 1779, 1790, 1793, 1801, 1802, 1803, 1807, 1812, 1817, 1818, 1825,
    1827, 1831, 1832, 1833, 1835, 1837, 1838, 1842, 1844, 1849, 1857, 1860,
    1862, 1879, 1887, 1889, 1890, 1894, 1897, 1906, 1909, 1912, 1918, 1933,
    1937, 1940, 1941,
  ]);
  assert.deepEqual(coverage.muscularStrength[3].exerciseIds, [
    1506, 1540, 1701, 1704, 1705, 1712, 1717, 1718, 1719, 1781, 1783, 1784,
    1789, 1794, 1796, 1800, 1808, 1822, 1824, 1828, 1830, 1839, 1843, 1846,
    1852, 1855, 1858, 1859, 1870, 1875, 1877, 1878, 1885, 1892, 1899, 1901,
    1904, 1905, 1913, 1914, 1915, 1938, 1939,
  ]);
  assert.deepEqual(coverage.balance[2].exerciseIds.filter(id => id >= 1700), [
    1702, 1703, 1706, 1709, 1710, 1755, 1765, 1767, 1793, 1801, 1802, 1807,
    1812, 1817, 1825, 1832, 1833, 1835, 1837, 1842, 1848, 1865, 1873, 1876,
    1879, 1886, 1888, 1889, 1894, 1897, 1906, 1918, 1923, 1927, 1940,
  ]);
  assert.deepEqual(coverage.balance[3].exerciseIds, [
    1506, 1507, 1508, 1509, 1540, 1705, 1711, 1712, 1714, 1717, 1768, 1769,
    1786, 1789, 1794, 1796, 1797, 1800, 1804, 1805, 1808, 1811, 1824, 1839,
    1846, 1847, 1851, 1864, 1869, 1870, 1875, 1880, 1892, 1893, 1898, 1899,
    1901, 1904, 1907, 1908, 1913, 1916, 1922, 1934, 1938, 1939,
  ]);
  assert.deepEqual(coverage.coordination[2].exerciseIds.filter(id => id >= 1700), [
    1702, 1703, 1706, 1709, 1710, 1730, 1731, 1732, 1761, 1762, 1763, 1766,
    1767, 1770, 1774, 1776, 1778, 1779, 1782, 1793, 1801, 1803, 1807, 1812,
    1816, 1817, 1818, 1825, 1827, 1832, 1835, 1837, 1838, 1842, 1844, 1850,
    1857, 1860, 1862, 1865, 1872, 1873, 1879, 1881, 1886, 1887, 1888, 1889,
    1894, 1897, 1906, 1909, 1918, 1919, 1923, 1924, 1927, 1928, 1930, 1933,
    1935, 1940, 1941, 1942,
  ]);
  assert.deepEqual(coverage.coordination[3].exerciseIds, [
    1506, 1531, 1532, 1533, 1534, 1535, 1705, 1707, 1708, 1712, 1714, 1715,
    1717, 1796, 1798, 1819, 1824, 1826, 1839, 1843, 1851, 1854, 1863, 1870,
    1878, 1880, 1904, 1907, 1908, 1913, 1914, 1915, 1916, 1921, 1922, 1934,
    1939,
  ]);
  assert.deepEqual(coverage.flexibility[3].exerciseIds, [
    1713, 1714, 1788, 1789, 1791, 1797, 1798, 1799, 1800, 1804, 1805, 1806,
    1808, 1811, 1813, 1814, 1819, 1820, 1821, 1823, 1828, 1830, 1839, 1841,
    1845, 1847, 1851, 1853, 1858, 1859, 1864, 1866, 1867, 1870, 1871, 1874,
    1875, 1877, 1878, 1880, 1882, 1884, 1885, 1891, 1893, 1895, 1896, 1899,
    1902, 1903, 1904, 1916, 1917, 1920, 1921, 1925, 1926, 1934, 1936, 1938,
    1939,
  ]);
  assert.deepEqual(coverage.power[3].exerciseIds, [
    458, 471, 1715, 1716, 1781, 1783, 1784, 1789, 1824, 1851, 1904, 1908,
    1914, 1915,
  ]);
  assert.ok(!coverage.muscularStrength[3].exerciseIds.includes(241));
  assert.deepEqual(coverage.reactionTime[2].exerciseIds, [1605,1615,1625,1635,1645]);
  assert.equal(coverage.reactionTime[3].count, 0);
  assert.deepEqual(coverage.speed[3].exerciseIds, [1910, 1911]);
});
test('invalid, repeated, unsorted, zero and fractional levels are rejected', () => {
  for (const invalid of [[],5,[0],[4],[5],[6],[1,1],[3,2],[1.5]]) {
    const copy = structuredClone(assessment); Object.values(copy.profiles)[0].levels.power = invalid;
    assert.throws(() => buildAudit(catalog,copy,context), /Invalid power levels/);
  }
  const copy = structuredClone(assessment);const p=Object.values(copy.profiles)[0];
  p.exerciseIds.push(p.exerciseIds[0]);
  assert.throws(() => buildAudit(catalog,copy,context), /assessed more than once/);
  p.exerciseIds.pop();delete p.levels.power;
  assert.throws(() => buildAudit(catalog,copy,context), /all ten characteristics/);
});
test('training conditions are required and static holds cannot claim speed or power', () => {
  const copy=structuredClone(assessment);const p=profileFor(copy,134);
  p.trainingConditions='';assert.throws(()=>buildAudit(catalog,copy,context), /training conditions/);
  p.trainingConditions='A deliberately specified synthetic test condition.';p.levels.power=[1];p.trainingCharacteristics.power=true;
  assert.throws(()=>buildAudit(catalog,copy,context), /Static exercise/);
});
test('reaction support follows actual decision task, including the difference between initiating and choosing', () => {
  const rows=audit().rows;
  assert.deepEqual(rows.find(r=>r.id===543).reactionTime,[1,2]);
  assert.deepEqual(rows.find(r=>r.id===1604).reactionTime,[1,2,3]);
  const copy=structuredClone(assessment);profileFor(copy,543).levels.reactionTime=[1,3];
  assert.throws(()=>buildAudit(catalog,copy,context), /matching actual reaction protocol/);
  const choice=structuredClone(assessment);profileFor(choice,1604).levels.reactionTime=[1,2];
  assert.throws(()=>buildAudit(catalog,choice,context), /matching actual reaction protocol/);
});
function fixture() {
  const exercises=[];const profiles={};const reactionProtocols=new Map();
  for(const level of [1,2,3]){
    const ids=[];
    for(let n=0;n<7;n++){
      const id=level*10+n;ids.push(id);exercises.push({id,name:`Synthetic ${id}`,mode:'Repetition',presentation:'Motion',reactionCueLevel:2,sequenceBlocks:[{exerciseId:id}]});
      reactionProtocols.set(id,{protocol:{1:'Initiation',2:'TwoChoice',3:'ContextChoice'}[level]});
    }
    profiles[level]={levels:Object.fromEntries(dimensions.map(d=>[d,[level]])),
      trainingCharacteristics:Object.fromEntries(dimensions.map(d=>[d,true])),exerciseIds:ids,
      basis:'Synthetic boundary fixture only, not an exercise assessment.',
      trainingConditions:'Synthetic boundary fixture only, not a physiological training claim.'};
  }
  const document = structuredClone(assessment);
  delete document.continuousReactionReview;
  document.profiles = profiles;
  return {exercises,document,context:{...context,reactionProtocols}};
}
test('seven distinct identities pass and seven records with only six identities fail',()=>{
  const f=fixture();assert.doesNotThrow(()=>assertMinimumCoverage(buildAudit(f.exercises,f.document,f.context).summary));
  f.exercises[1].sessionMovementId=f.exercises[0].id;
  const {summary}=buildAudit(f.exercises,f.document,f.context);
  assert.equal(summary.coverage.muscularStrength[1].exerciseCount,7);
  assert.equal(summary.coverage.muscularStrength[1].count,6);
  assert.throws(()=>assertMinimumCoverage(summary),/at least 7 distinct session movements/);
});
test('a sequence member cannot count again or qualify a sequence at a level its partner does not train', () => {
  const f = fixture();
  const [root, member] = f.exercises;
  root.sequenceBlocks.push({ exerciseId: member.id });
  member.sequenceBlocks = [];
  const { summary } = buildAudit(f.exercises, f.document, f.context);
  assert.equal(summary.coverage.muscularStrength[1].count, 6);
  assert.ok(!summary.coverage.muscularStrength[1].exerciseIds.includes(member.id));
  root.sequenceBlocks.push({ exerciseId: 20 });
  assert.equal(buildAudit(f.exercises, f.document, f.context).summary.coverage.muscularStrength[1].count, 5);
});
test('maximum level alone never populates an unlisted lower level',()=>{
  const f=fixture();f.document.profiles[1].exerciseIds.pop();f.exercises=f.exercises.filter(e=>e.id!==16);
  const {summary}=buildAudit(f.exercises,f.document,f.context);
  assert.equal(summary.coverage.power[1].count,6);assert.equal(summary.coverage.power[3].count,7);
  assert.throws(()=>assertMinimumCoverage(summary),/power 1: 6\/7/);
});
test('an explicit multi-level set counts in each supported cell without alias multiplication',()=>{
  const f=fixture();f.document.profiles[1].levels.muscularStrength=[1,2,3];
  const {summary}=buildAudit(f.exercises,f.document,f.context);
  assert.deepEqual([1,2,3].map(l=>summary.coverage.muscularStrength[l].count),[7,14,14]);
});
test('check cannot bypass a failed minimum using report-only',()=>{
  assert.throws(()=>execFileSync(process.execPath,[fileURLToPath(new URL('../../tools/generate-exercise-fitness-ceiling-scores.mjs',import.meta.url)),'--check','--report-only'],{encoding:'utf8',stdio:'pipe'}),e=>e.status!==0&&/cannot bypass/.test(e.stderr));
});
