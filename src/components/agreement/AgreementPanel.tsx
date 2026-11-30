import { useEffect, useMemo, useState } from 'react';
import { Download, FileSignature, Pencil } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { Client, Project } from '../../types';
import { COMPANY_LABELS, inheritProjectCompany } from '../../domain/company';
import { SAMPLE_AGREEMENT_TEMPLATE } from '../../domain/agreementTemplates';
import { renderTemplate } from '../../domain/templateRenderer';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { usePDFDownload } from '../../hooks/usePDFDownload';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

interface AgreementRow { id: string; project_id: string; rendered_title: string; rendered_content: string; status: string; generated_at: string }

export function AgreementPanel({ client, projects }: { client: Client; projects: Project[] }) {
  const { user } = useAuth();
  const { downloadPDF, loading: downloading } = usePDFDownload();
  const [projectId, setProjectId] = useState(projects[0]?.id || '');
  const [agreements, setAgreements] = useState<AgreementRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(false);
  const [editedContent, setEditedContent] = useState('');
  const project = projects.find((item) => item.id === projectId);

  useEffect(() => {
    void supabase.from('project_agreements').select('id, project_id, rendered_title, rendered_content, status, generated_at').eq('client_id', client.id).order('generated_at', { ascending: false }).then(({ data }) => setAgreements((data || []) as AgreementRow[]));
  }, [client.id]);

  const preview = useMemo(() => {
    if (!project) return null;
    const company = inheritProjectCompany(client.default_company, project.company);
    const values = {
      date: new Date().toLocaleDateString('en-IN'),
      company_name: COMPANY_LABELS[company], client_name: client.name, project_name: project.name,
      client_email: client.email || 'Not provided', client_phone: client.phone || 'Not provided',
      client_address: [client.address, client.state].filter(Boolean).join(', ') || 'Not provided',
      service_details: project.service_details || project.description || 'To be confirmed',
      proposed_price: project.proposed_price == null ? 'To be confirmed' : formatCurrency(project.proposed_price),
      contract_value: project.contract_value == null ? 'Not confirmed' : formatCurrency(project.contract_value),
    };
    return { title: renderTemplate(SAMPLE_AGREEMENT_TEMPLATE.title, values), content: renderTemplate(SAMPLE_AGREEMENT_TEMPLATE.body, values) };
  }, [client, project]);

  async function generate() {
    if (!project || !preview) return;
    setSaving(true); setMessage('');
    const renderedContent = editedContent || preview.content;
    const { data, error } = await supabase.from('project_agreements').insert({ client_id: client.id, project_id: project.id, template_key: SAMPLE_AGREEMENT_TEMPLATE.key, template_name: SAMPLE_AGREEMENT_TEMPLATE.name, rendered_title: preview.title, rendered_content: renderedContent, generated_by: user?.id || null }).select('id, project_id, rendered_title, rendered_content, status, generated_at').single();
    if (error) setMessage(error.message); else { setAgreements((rows) => [data as AgreementRow, ...rows]); setMessage('Agreement snapshot generated.'); }
    setSaving(false);
  }

  async function downloadAgreement(title: string, content: string, filename: string) {
    await downloadPDF(async () => {
      const { AgreementPDF } = await import('./AgreementPDF');
      return { document: <AgreementPDF title={title} content={content} /> };
    }, filename);
  }

  return (
    <div className="space-y-5">
      <Card padding={false} className="overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <FileSignature size={21} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-gray-900">Publishing Agreement</h2>
              <p className="mt-1 text-sm text-gray-500">Prepare an agreement for the selected project.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${preview ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-600'}`}>{preview ? 'Draft ready' : 'Select a project'}</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">Sample template</span>
          </div>
        </div>
        <div className="grid grid-cols-1 items-end gap-5 border-t border-gray-100 p-5 sm:p-6 xl:grid-cols-[minmax(240px,1fr)_auto]">
          <div className="min-w-0">
            <label htmlFor="agreement-project" className="mb-2 block text-sm font-medium text-gray-700">Project</label>
            <select id="agreement-project" value={projectId} onChange={(event) => { setProjectId(event.target.value); setEditedContent(''); setEditing(false); }} className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-slate-400">
              <option value="">Select project</option>
              {projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" disabled={!preview} onClick={() => { if (preview && !editedContent) setEditedContent(preview.content); setEditing((value) => !value); }}><Pencil size={15} /> {editing ? 'Done editing' : 'Edit'}</Button>
            <Button onClick={generate} disabled={!preview} loading={saving}><FileSignature size={15} /> Generate PDF record</Button>
            {preview && <Button variant="outline" loading={downloading} onClick={() => downloadAgreement(preview.title, editedContent || preview.content, `${project?.name || 'agreement'}-preview.pdf`)}><Download size={15} /> Download PDF</Button>}
          </div>
        </div>
        {message && <p role="status" className="mx-5 mb-5 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600 sm:mx-6 sm:mb-6">{message}</p>}
      </Card>

      {preview && editing && (
        <Card>
          <h3 className="text-base font-semibold text-gray-900">Edit agreement</h3>
          <textarea aria-label="Agreement content" value={editedContent} onChange={(event) => setEditedContent(event.target.value)} rows={12} className="mt-4 w-full rounded-lg border border-gray-200 p-3 text-sm leading-7 focus:outline-none focus:ring-2 focus:ring-slate-400" />
        </Card>
      )}

      <Card padding={false}>
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 sm:px-6">
          <h3 className="text-sm font-semibold text-gray-900">Generated agreements</h3>
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500">{agreements.length}</span>
        </div>
        {agreements.length === 0 ? <p className="p-6 text-sm text-gray-400">No generated agreement snapshots.</p> : (
          <div className="divide-y divide-gray-100">
            {agreements.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6">
                <div className="min-w-0"><p className="text-sm font-semibold text-gray-800">{item.rendered_title}</p><p className="mt-1 text-xs text-gray-400">{formatDate(item.generated_at)} · {item.status}</p></div>
                <Button size="sm" variant="ghost" onClick={() => downloadAgreement(item.rendered_title, item.rendered_content, `${item.rendered_title}.pdf`)}><Download size={14} /></Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
