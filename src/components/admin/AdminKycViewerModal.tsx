import React from 'react';
import { ApiClient, getApiBaseUrl } from '../../api/client';
import { CheckCircle2, ShieldCheck } from 'lucide-react';

interface AdminKycViewerModalProps {
  inspectingKycDoc: any | null;
  onClose: () => void;
  onRejectClick: (farmerId: string) => void;
  onApproveKyc: (farmerId: string) => void;
}

export const AdminKycViewerModal: React.FC<AdminKycViewerModalProps> = ({
  inspectingKycDoc,
  onClose,
  onRejectClick,
  onApproveKyc,
}) => {
  const source = inspectingKycDoc?.kyc_document_url || inspectingKycDoc?.documentUrl || '';
  const farmerId = inspectingKycDoc?.id;
  const [preview, setPreview] = React.useState({ source: '', url: '', failed: false });
  React.useEffect(() => {
    if (!source.startsWith('private-kyc:') || !farmerId) return;
    const abort = new AbortController();
    let url = '';
    fetch(getApiBaseUrl() + '/admin/kyc-document/' + encodeURIComponent(farmerId), {
      headers: { Authorization: 'Bearer ' + ApiClient.getToken() },
      signal: abort.signal,
      cache: 'no-store',
    }).then(response => {
      if (!response.ok) throw new Error('Document unavailable');
      return response.blob();
    }).then(blob => {
      if (abort.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setPreview({ source, url, failed: false });
    }).catch(() => {
      if (!abort.signal.aborted) setPreview({ source, url: '', failed: true });
    });
    return () => {
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, farmerId]);
  if (!inspectingKycDoc) return null;

  const farmerPhone = inspectingKycDoc.farmer_phone || inspectingKycDoc.phone || '';
  const docUrl = source === preview.source ? preview.url : '';
  const docNumber = inspectingKycDoc.kyc_document_number || inspectingKycDoc.documentNumber || 'Not provided';
  const docType = inspectingKycDoc.kyc_document_type || inspectingKycDoc.documentType || 'KYC Document';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-fade-in">
      <div className="w-full max-w-2xl bg-white dark:bg-[#181F1A] rounded-3xl shadow-2xl border border-zinc-200 dark:border-zinc-800 p-6 space-y-5 max-h-[90vh] overflow-y-auto no-scrollbar">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-emerald-600" />
            <div>
              <h3 className="font-black text-base text-zinc-900 dark:text-white">
                Official Farmer Proof Document Review
              </h3>
              <span className="text-xs text-zinc-500">
                {inspectingKycDoc.farmer_name} • {inspectingKycDoc.farm_name}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-600 rounded-full"
          >
            ✕
          </button>
        </div>

        <div className="space-y-2">
          <span className="text-[11px] font-black uppercase text-zinc-400 tracking-wider">
            Submitted Document ({docType})
          </span>

          <div className="p-4 bg-zinc-50 dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-700 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <div>
                <span className="text-zinc-500 text-[10px] block">Document Number</span>
                <span className="font-mono font-bold text-zinc-900 dark:text-white tracking-wider">{docNumber}</span>
              </div>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                {inspectingKycDoc.verification_status || 'pending'}
              </span>
            </div>

            {docUrl ? (
              <div className="rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-black/30">
                {source.toLowerCase().endsWith('.pdf') ? (
                  <a
                    href={docUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block p-4 text-center text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    Open Submitted PDF Document ↗
                  </a>
                ) : (
                  <img
                    src={docUrl}
                    alt={`Uploaded ${docType}`}
                    className="w-full max-h-80 object-contain"
                  />
                )}
              </div>
            ) : (
              <div className="p-6 text-center rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-xs text-zinc-500">
                {!source.startsWith('private-kyc:') ? 'Request a new private document upload.' : preview.source === source && preview.failed ? 'Document unavailable. Reopen to retry.' : 'Loading document…'}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-zinc-200 dark:border-zinc-800">
              <div>
                <span className="text-zinc-500 text-[10px] block">Farmer / Farm</span>
                <span className="font-bold text-zinc-900 dark:text-white">{inspectingKycDoc.farmer_name} — {inspectingKycDoc.farm_name}</span>
              </div>
              <div>
                <span className="text-zinc-500 text-[10px] block">Location</span>
                <span className="font-bold text-zinc-900 dark:text-white">{inspectingKycDoc.city}, {inspectingKycDoc.location}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-zinc-200 dark:border-zinc-800">
          {farmerPhone ? (
            <a
              href={`https://wa.me/${farmerPhone.replace(/[^0-9]/g, '').length === 10 ? `91${farmerPhone.replace(/[^0-9]/g, '')}` : farmerPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Namaste ${inspectingKycDoc.farmer_name}! We are reviewing your HALDHAR Farmer Verification documents.`)}`}
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-2 bg-green-50 text-green-700 border border-green-200 hover:bg-green-100 rounded-xl font-bold text-xs flex items-center gap-1.5 transition"
            >
              <span>💬 WhatsApp Farmer</span>
            </a>
          ) : (
            <span className="text-xs text-zinc-400">No phone number on file</span>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={() => onRejectClick(inspectingKycDoc.id)}
              className="px-4 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl font-bold text-xs transition"
            >
              Reject Documents
            </button>
            <button
              disabled={!docUrl}
              onClick={() => onApproveKyc(inspectingKycDoc.id)}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-md transition flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Approve & Grant Verified Green Badge</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
