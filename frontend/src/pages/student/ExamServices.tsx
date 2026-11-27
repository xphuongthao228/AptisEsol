import { Award, CalendarPlus, ExternalLink, FileSearch } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';

const sections = [
  {
    id: 'register',
    label: 'Đăng ký thi',
    icon: CalendarPlus
  },
  {
    id: 'results',
    label: 'Tra điểm',
    icon: FileSearch
  }
];

export function ExamServices() {
  const [searchParams] = useSearchParams();
  const section = sections.find(({ id }) => id === searchParams.get('section')) ?? sections[0];

  return (
    <section className="mx-auto max-w-screen-xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <h1 className="mb-6 text-2xl font-extrabold text-navy sm:text-3xl">Đăng ký thi &amp; Tra điểm</h1>
      <div className="overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-soft">
        <nav aria-label="Dịch vụ thi Aptis" className="grid grid-cols-2 gap-2 border-b border-brand-100 p-2">
          {sections.map(({ id, label, icon: SectionIcon }) => (
            <Link
              key={id}
              to={{ search: id === 'register' ? '' : `?section=${id}` }}
              aria-current={section.id === id ? 'page' : undefined}
              className={`flex items-center justify-center gap-2 rounded-xl px-2 py-3 text-sm font-extrabold transition ${
                section.id === id ? 'bg-brand-50 text-brand-700' : 'text-navy hover:bg-brand-50'
              }`}
            >
              <SectionIcon size={18} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
        {section.id === 'results' ? (
          <div className="grid gap-4 p-4 sm:p-6 md:grid-cols-2 lg:gap-6 lg:p-8">
            <article className="rounded-xl border border-brand-100 p-4 sm:p-6">
              <h2 className="flex items-center gap-2 text-xl font-extrabold text-navy">
                <Award size={22} className="shrink-0" aria-hidden="true" />
                Cách 1 · Chứng chỉ điện tử British Council
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                Đợt này hội đồng thi trả kết quả khá nhanh. Sau khoảng 2 ngày kể từ ngày thi, bạn có thể kiểm tra
                xem chứng chỉ điện tử đã có chưa. Chứng chỉ là bản mềm, còn trang tra cứu trên web hiển thị điểm 4 kỹ năng.
              </p>
              <ol className="mb-5 mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-600">
                <li>Bấm nút bên dưới để mở trang truy cập chứng chỉ.</li>
                <li>Nhập email bạn đã dùng để đăng ký thi và gửi yêu cầu.</li>
                <li>Mở email và bấm vào đường dẫn được gửi để xem chứng chỉ.</li>
              </ol>
              <a
                className="btn-primary inline-flex items-center gap-2"
                href="https://v2.eu.accounts.accredible.com/retrieve-credentials?app=recipient-portal&origin=https:%2F%2Fcredentials.britishcouncil.org%2Fissuer%2F10000025%2Fcredentials"
                target="_blank"
                rel="noopener noreferrer"
              >
                Truy cập chứng chỉ British Council
                <ExternalLink size={16} className="shrink-0" aria-hidden="true" />
              </a>
            </article>
            <article className="rounded-xl border border-brand-100 p-4 sm:p-6">
              <h2 className="flex items-center gap-2 text-xl font-extrabold text-navy">
                <FileSearch size={22} className="shrink-0" aria-hidden="true" />
                Cách 2 · Tra điểm trên Aptis Tests
              </h2>
              <p className="mb-5 mt-3 text-sm leading-6 text-slate-600">
                Xem điểm 4 kỹ năng trên trang tra cứu kết quả thi Aptis.
              </p>
              <a className="btn-primary inline-flex items-center gap-2" href="https://aptistests.vn/tra-cuu" target="_blank" rel="noopener noreferrer">
                Mở trang tra điểm
                <ExternalLink size={16} aria-hidden="true" />
              </a>
            </article>
            <div className="space-y-1 rounded-lg bg-brand-50 px-4 py-3 text-sm leading-6 text-brand-700 md:col-span-2">
              <p><strong>Lưu ý</strong></p>
              <p>Chứng chỉ bản cứng sẽ được cấp sau 7–10 ngày kể từ khi có kết quả. Bạn nhận chứng chỉ tại địa điểm thi.</p>
              <p>Nếu chưa tra được điểm, bạn có thể cần đợi thêm 2–3 ngày rồi tra lại trên Aptis Tests.</p>
            </div>
          </div>
        ) : (
          <div className="p-5 sm:p-8">
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-navy">
              <CalendarPlus size={22} aria-hidden="true" />
              Đăng ký thi
            </h2>
            <p className="mb-5 mt-2 text-sm leading-6 text-slate-600">Xem lịch thi và đăng ký kỳ thi Aptis trên Aptis Tests.</p>
            <div className="mb-5 rounded-lg bg-brand-50 px-4 py-3 text-sm leading-6 text-brand-700">
              <h3 className="font-extrabold">Lưu ý trước khi đăng ký thi</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>Kiểm tra loại bài thi Aptis mà trường hoặc đơn vị nhận chứng chỉ yêu cầu.</li>
                <li>Kiểm tra ngày, ca và địa điểm thi trước khi chọn lịch.</li>
                <li>Điền họ tên, ngày sinh và số giấy tờ đúng theo giấy tờ tùy thân bạn sẽ dùng khi đi thi.</li>
                <li>Dùng email bạn có thể truy cập và kiểm tra lại địa chỉ trước khi gửi. Bạn sẽ dùng email này để tra cứu chứng chỉ điện tử.</li>
                <li>Đăng ký trước ngày thi ít nhất <strong>11 ngày</strong>. Bạn nên đăng ký sớm hơn vì các ca thi dễ hết chỗ.</li>
              </ul>
            </div>
            <a className="btn-primary inline-flex items-center gap-2" href="https://aptistests.vn/" target="_blank" rel="noopener noreferrer">
              Mở trang đăng ký thi
              <ExternalLink size={16} aria-hidden="true" />
            </a>
          </div>
        )}
      </div>
    </section>
  );
}
