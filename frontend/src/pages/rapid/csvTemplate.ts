import { downloadCsv, Prompt, RapidDocument, RapidSkill } from './model';

function question(id: string, text: string, labels: string[], answer: number): Prompt {
  const options = labels.map((label, index) => ({ id: 'a' + (index + 1), text: label }));
  return { id, kind: 'CHOICE', text, options, correctIds: [options[answer].id] };
}

function sampleDocument(skill: RapidSkill, part: number): RapidDocument {
  if (skill === 'READING') {
    switch (part) {
      case 2: {
        const story = question('story', 'Put the sentences in the correct order.',
          ['We arrived at the park.', 'We packed our lunch.', 'We ate under a tree.'], 1);
        return { questions: [{ ...story, kind: 'ORDER', correctIds: ['a2', 'a1', 'a3'] }] };
      }
      case 3:
        return {
          groups: { A: { text: 'I cycle to work.' }, B: { text: 'I take the bus.' },
            C: { text: 'I walk to work.' }, D: { text: 'I work at home.' } },
          questions: [question('q1', 'Who travels by bike?', ['A', 'B', 'C', 'D'], 0)],
        };
      case 4:
        return { questions: [question('q1', 'Cycling to work saves money and helps people stay active.',
          ['Benefits of cycling', 'Buying a car', 'Public transport'], 0)] };
      default:
        return { questions: [question('q1', 'I usually ___ to work by bus.', ['go', 'make', 'take'], 0)] };
    }
  }
  switch (part) {
    case 2: {
      const activities = ['Reading', 'Cycling', 'Cooking', 'Swimming', 'Painting', 'Singing'];
      return {
        transcript: 'Person 1: I read after work.\nPerson 2: I cycle on Sundays.\nPerson 3: I cook for friends.\nPerson 4: I swim every week.',
        questions: activities.slice(0, 4).map((_, index) => question('p' + (index + 1), 'Person ' + (index + 1), activities, index)),
      };
    }
    case 3:
      return {
        transcript: 'Man: The park is quiet, and it needs more trees.\nWoman: The park needs more benches. I agree about the trees.',
        questions: [
          question('q1', 'The park is quiet.', ['Man', 'Woman', 'Both'], 0),
          question('q2', 'The park needs more benches.', ['Man', 'Woman', 'Both'], 1),
          question('q3', 'The park needs more trees.', ['Man', 'Woman', 'Both'], 2),
          question('q4', 'The speaker agrees with the suggestion about trees.', ['Man', 'Woman', 'Both'], 1),
        ],
      };
    case 4:
      return {
        transcript: 'The library opens earlier on weekdays. At weekends, the study rooms must be booked in advance.',
        questions: [
          question('q1', 'When does the library open earlier?', ['On weekdays', 'On weekends', 'On holidays'], 0),
          question('q2', 'What must visitors book at weekends?', ['Tickets', 'Study rooms', 'Library cards'], 1),
        ],
      };
    default:
      return {
        transcript: 'Let’s meet at the library at ten tomorrow.',
        questions: [question('q1', 'Where will they meet?', ['At the station', 'At the library', 'At the park'], 1)],
      };
  }
}

export function downloadRapidTemplate(skill: RapidSkill, part: number) {
  const label = skill === 'READING' ? 'Reading' : 'Listening';
  const ordering = skill === 'READING' && part === 2;
  const rows = [
    ['skill', 'part', 'title', 'title_vi', 'exam_version', 'status', 'fire_level', 'audio_url', 'key_en', 'key_vi', 'document_json'],
    [skill, part, `${label} Part ${part} sample`, `Bài mẫu ${label} Part ${part}`, 'Mẫu 01', 'DRAFT', '0', '',
      ordering ? 'Pack lunch → Arrive at the park → Eat under a tree' : 'Replace with your key',
      ordering ? 'Chuẩn bị bữa trưa → Đến công viên → Ăn dưới gốc cây' : 'Thay bằng key của bạn', JSON.stringify(sampleDocument(skill, part))],
  ];
  const csv = rows.map(row => row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(',')).join('\r\n');
  downloadCsv('\uFEFF' + csv + '\r\n', `hoc-key-mau-${skill.toLowerCase()}-part-${part}.csv`);
}
