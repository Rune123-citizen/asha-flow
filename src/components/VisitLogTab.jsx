import {
  ClipboardList,
  MessageSquare,
  Phone,
  Trash2,
  WifiOff,
  CheckCircle2,
} from 'lucide-react';
import { buildPhcReferral } from '../engines/triageEngine';

export default function VisitLogTab({ visits, onDeleteVisit, onOpenVisit }) {
  if (!visits.length) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-xs">
        <ClipboardList className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-800">No Saved Visits Yet</h2>
        <p className="text-sm text-slate-500 mt-1">
          Confirmed patient records appear here automatically and persist in local storage even when rural internet drops.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3.5 pb-4">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
          Saved Field Visits ({visits.length})
        </h2>
        <span className="text-xs text-slate-500">Stored locally</span>
      </div>

      {visits.map((entry) => {
        const { record, triage, syncStatus } = entry;
        const referral = buildPhcReferral(record, triage);

        const badgeClass =
          triage.level === 'RED'
            ? 'bg-red-100 text-red-800 border-red-200'
            : triage.level === 'YELLOW'
            ? 'bg-amber-100 text-amber-900 border-amber-200'
            : 'bg-emerald-100 text-emerald-800 border-emerald-200';

        return (
          <div
            key={record.id}
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => onOpenVisit(entry)}
                className="text-left"
              >
                <h3 className="text-base font-extrabold text-slate-900">
                  {record.patientName}
                </h3>
                <p className="text-xs text-slate-500">
                  {record.age ? `Age ${record.age} • ` : ''}
                  {record.pregnancyMonth ? `${record.pregnancyMonth}m pregnant • ` : ''}
                  BP {record.bloodPressure?.raw}
                </p>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full border ${badgeClass}`}
                >
                  {triage.level}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteVisit(record.id)}
                  aria-label="Delete visit"
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <p className="text-xs font-semibold text-slate-700">
              {triage.bannerTitle}
              {record.symptoms?.length ? ` — ${record.symptoms.join(', ')}` : ''}
            </p>

            {/* Sync Status Badge */}
            <div className="flex items-center justify-between text-xs">
              {syncStatus === 'queued' ? (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-full">
                  <WifiOff className="w-3.5 h-3.5" />
                  Offline — queued to sync
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Synced to PHC Log
                </span>
              )}
              <span className="text-slate-400">
                {new Date(record.timestamp).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>

            {/* One-tap WhatsApp & SMS Referral Actions */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <a
                href={referral.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="py-2.5 px-3 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <MessageSquare className="w-4 h-4" />
                WhatsApp PHC
              </a>
              <a
                href={referral.smsUrl}
                className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Phone className="w-4 h-4" />
                SMS Referral
              </a>
            </div>
          </div>
        );
      })}
    </div>
  );
}