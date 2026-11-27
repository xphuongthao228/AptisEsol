import { useState } from 'react';

const bands = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1'];
const a1Index = bands.indexOf('A1');
const a2Index = bands.indexOf('A2');
const b1Index = bands.indexOf('B1');
const b2Index = bands.indexOf('B2');
const c1Index = bands.indexOf('C1');

const skillThresholds = {
  Reading: [8, 14, 24, 37, 45],
  Listening: [8, 14, 24, 34, 41],
  Writing: [8, 14, 26, 39, 46],
  Speaking: [8, 14, 26, 41, 46]
};

type Skill = keyof typeof skillThresholds;
const skills = Object.keys(skillThresholds) as Skill[];
const grammarThresholds: Record<Skill, number[]> = {
  Reading: [36, 44],
  Listening: [40],
  Writing: [38],
  Speaking: [40]
};
const grammar = 'Grammar & Vocabulary';
const scoreFields = ['Reading', 'Listening', grammar, 'Writing', 'Speaking'] as const;
const initialScores = { Reading: 0, Listening: 0, [grammar]: 0, Writing: 0, Speaking: 0 };

function minimumScores(skill: Skill, grammarScore: number) {
  return [0, ...skillThresholds[skill].map((minimum) => {
    const grammarTieBreak = grammarThresholds[skill].includes(minimum - 1);
    return grammarTieBreak && grammarScore > 32 ? minimum - 1 : minimum;
  })];
}

function skillBandIndex(skill: Skill, score: number, grammarScore: number) {
  return minimumScores(skill, grammarScore).reduce((band, minimum, index) => {
    return score >= minimum ? index : band;
  }, 0);
}

function overallBandIndex(bandPoints: number) {
  return Math.floor((bandPoints + 2) / 4);
}

function planForAim(scores: typeof initialScores, aim: number) {
  if (aim < b1Index) {
    const targets = { ...scores };
    const targetBands = aim === a2Index
      ? { Reading: b2Index, Listening: b1Index, Writing: a2Index, Speaking: a1Index }
      : { Reading: aim, Listening: aim, Writing: aim, Speaking: aim };
    for (const skill of skills) {
      const minimum = minimumScores(skill, scores[grammar])[targetBands[skill]];
      targets[skill] = Math.max(scores[skill], minimum);
    }
    return targets;
  }

  let bestScores: typeof scores | null = null;
  let bestIncrease = Infinity;

  function search(
    skillIndex: number,
    bandPoints: number,
    increase: number,
    targets: typeof scores
  ) {
    if (increase >= bestIncrease) return;
    if (skillIndex === skills.length) {
      if (overallBandIndex(bandPoints) >= aim) {
        bestScores = targets;
        bestIncrease = increase;
      }
      return;
    }

    const skill = skills[skillIndex];
    const currentBand = skillBandIndex(skill, scores[skill], targets[grammar]);
    const minimums = minimumScores(skill, targets[grammar]);
    const minimumBand = aim === c1Index
      ? Math.max(currentBand, b2Index)
      : skill === 'Reading'
      ? c1Index
      : skill === 'Listening'
        ? Math.max(currentBand, b1Index)
        : Math.max(currentBand, 1);
    const maximumBand = aim !== c1Index && skill === 'Listening'
      ? Math.max(currentBand, b2Index)
      : c1Index;
    // Try higher bands first so equal-cost plans favor earlier skills.
    for (let band = maximumBand; band >= minimumBand; band--) {
      const improvesSkill = band > currentBand;
      const targetScore = improvesSkill ? minimums[band] : scores[skill];
      search(
        skillIndex + 1,
        bandPoints + band,
        increase + targetScore - scores[skill],
        { ...targets, [skill]: targetScore }
      );
    }
  }

  search(0, 0, 0, scores);
  return bestScores;
}

export function ExamScoreCalculator() {
  const [scores, setScores] = useState(initialScores);
  const [aim, setAim] = useState('');
  const skillBands = {
    Reading: skillBandIndex('Reading', scores.Reading, scores[grammar]),
    Listening: skillBandIndex('Listening', scores.Listening, scores[grammar]),
    Writing: skillBandIndex('Writing', scores.Writing, scores[grammar]),
    Speaking: skillBandIndex('Speaking', scores.Speaking, scores[grammar])
  };
  const bandPoints = Object.values(skillBands).reduce((sum, band) => sum + band, 0);
  const overallIndex = overallBandIndex(bandPoints);
  const aimIndex = bands.indexOf(aim);
  const targetScores = aimIndex >= 0 ? planForAim(initialScores, aimIndex) : null;
  const projectedBand = targetScores && bands[overallBandIndex(skills.reduce(
    (sum, skill) => sum + skillBandIndex(skill, targetScores[skill], targetScores[grammar]),
    0
  ))];

  return (
    <section aria-labelledby="score-calculator-heading" className="space-y-4 rounded-2xl border border-brand-100 p-4 sm:p-6">
      <div className="space-y-2">
        <h2 id="score-calculator-heading" className="text-2xl font-bold">Tính điểm Aptis tham khảo</h2>
        <p>Kéo từng thanh để chọn điểm từ 0 đến 50.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {scoreFields.map((field, index) => {
          const inputId = `aptis-score-${index}`;
          return (
            <div key={field} className="space-y-2 rounded-xl border border-brand-100 p-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={inputId} className="font-semibold">{field}</label>
                <span className="whitespace-nowrap tabular-nums">
                  {scores[field]}/50{field !== grammar && <strong className="ml-2">{bands[skillBands[field]]}</strong>}
                </span>
              </div>
              <input
                id={inputId}
                type="range"
                min={0}
                max={50}
                step={1}
                value={scores[field]}
                onChange={(event) => setScores({ ...scores, [field]: event.currentTarget.valueAsNumber })}
                className="block h-7 w-full accent-brand-600"
              />
            </div>
          );
        })}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-brand-100 p-3" aria-live="polite">
          <span className="font-semibold">Band tổng tham khảo</span>
          <strong className="text-3xl">{bands[overallIndex]}</strong>
        </div>
      </div>

      <section aria-labelledby="score-aim-heading" className="space-y-3 rounded-xl border border-brand-100 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="score-aim-heading" className="font-bold">
            <label htmlFor="aptis-score-aim">Aim band tổng</label>
          </h3>
          <select
            id="aptis-score-aim"
            value={aim}
            onChange={(event) => setAim(event.currentTarget.value)}
            className="rounded-lg border border-brand-100 bg-transparent px-3 py-2"
          >
            <option value="">Chọn band mục tiêu</option>
            {bands.slice(1).map((band) => <option key={band} value={band}>{band}</option>)}
          </select>
        </div>

        {targetScores && (
          <div className="space-y-2" aria-live="polite">
            <p>Mốc điểm gợi ý cho mục tiêu <strong>{aim}</strong>, tính theo ngưỡng Grammar &amp; Vocabulary 0–32.</p>
            <p>Band tổng dự kiến <strong>{projectedBand}</strong></p>
            <ul className="list-disc space-y-1 pl-5">
              {skills.map((skill) => (
                <li key={skill}>
                  <strong>{skill} {bands[skillBandIndex(skill, targetScores[skill], targetScores[grammar])]}</strong>
                  {' · '}{targetScores[skill]}/50
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <details className="rounded-xl border border-brand-100 p-3">
        <summary className="cursor-pointer font-semibold">Cách tính điểm</summary>
        <div className="mt-3 space-y-2 text-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <caption className="mb-2 text-left">Điểm tối thiểu để đạt từng band khi Grammar &amp; Vocabulary từ 0 đến 32</caption>
              <thead>
                <tr className="border-b border-brand-100">
                  <th scope="col" className="p-2">Kỹ năng</th>
                  {bands.map((band) => <th key={band} scope="col" className="p-2">{band}</th>)}
                </tr>
              </thead>
              <tbody>
                {Object.entries(skillThresholds).map(([skill, thresholds]) => (
                  <tr key={skill} className="border-b border-brand-100">
                    <th scope="row" className="p-2">{skill}</th>
                    {[0, ...thresholds].map((minimum) => <td key={minimum} className="p-2">{minimum}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>Grammar &amp; Vocabulary từ 33 điểm giúp nâng band tại các mốc sát ranh. Reading 36 lên B2, Reading 44 và Listening 40 lên C1, Writing 38 và Speaking 40 lên B2.</p>
          <p>Quy A0 đến C1 thành 0 đến 5 điểm, lấy trung bình band của Reading, Listening, Writing và Speaking rồi làm tròn đến band gần nhất. Mốc giữa hai band được làm tròn lên.</p>
          <p>Ví dụ, A2 + B1 + C1 + B2 cho trung bình 3,5 và được tính là B2.</p>
          <p>Các mốc điểm trên trang dùng để ước tính theo ảnh tham khảo.</p>
        </div>
      </details>
    </section>
  );
}
