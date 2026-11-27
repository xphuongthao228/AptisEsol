import { Link } from 'react-router-dom';
import { ExamScoreCalculator } from './ExamScoreCalculator';

export function ExamStrategy() {
  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="space-y-3">
        <h1 className="text-3xl font-extrabold sm:text-4xl">Chiến thuật ôn thi Aptis</h1>
        <div className="flex flex-wrap gap-3">
          <Link to="/app/mock-tests" className="btn-primary">Làm đề thi thử</Link>
          <Link to="/app/tests/parts" className="btn-secondary">Luyện theo từng part</Link>
        </div>
      </header>

      <ExamScoreCalculator />
    </div>
  );
}
