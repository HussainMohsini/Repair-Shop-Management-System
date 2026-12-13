import { useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Empty, Err, Field, MdSelect, Modal, Pager, Spinner, StatusBadge, usePagedList } from "../components/ui";

export default function Expenses() {
  const t = useT(); const { can } = useAuth();
  const { data, loading, error, params, setParams, reload } = usePagedList("/expenses");
  const [editing, setEditing] = useState<any | null>(null);
  return (
    <div>
      <div className="page-title"><h1>{t("expenses")}</h1><div className="spacer" />
        {can("expenses.create") && <button className="btn primary" onClick={() => setEditing({})}>+ {t("expense")}</button>}
      </div>
      <div className="toolbar"><input type="search" placeholder={`${t("search")}…`} value={params.search} onChange={(e) => setParams({ ...params, search: e.target.value, page: 1 })} /></div>
      <div className="card table-wrap">
        {loading ? <Spinner /> : error ? <Err e={error} /> : data.items.length === 0 ? <Empty /> : (
          <table className="grid">
            <thead><tr><th>{t("expenseDate")}</th><th>{t("category")}</th><th>{t("description")}</th><th>{t("payee")}</th><th>{t("amount")}</th><th>{t("status")}</th><th>{t("actions")}</th></tr></thead>
            <tbody>{data.items.map((e) => (
              <tr key={e.id}>
                <td className="num">{e.expense_date}</td><td>{e.category?.label_en || "—"}</td>
                <td>{e.description}</td><td>{e.payee || "—"}</td>
                <td className="num"><b>{e.amount} {e.currency}</b></td>
                <td><StatusBadge code={e.status} label={t(e.status as any)} /></td>
                <td>{e.status === "posted" && <>
                  {can("expenses.update") && <button className="btn sm" onClick={() => setEditing(e)}>{t("edit")}</button>}
                  {can("expenses.reverse") && <button className="btn sm danger" onClick={async () => {
                    const reason = prompt(t("reason")); if (!reason) return;
                    await api.post(`/expenses/${e.id}/reverse`, { reason }); reload();
                  }}>{t("reverse")}</button>}
                </>}</td>
              </tr>))}
            </tbody></table>)}
        <Pager page={params.page} total={data.total} pageSize={params.page_size} onPage={(p) => setParams({ ...params, page: p })} />
      </div>
      {editing && <ExpenseModal e={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

function ExpenseModal({ e: exp, onClose, onSaved }: any) {
  const t = useT(); const isEdit = !!exp.id;
  const [f, setF] = useState({ category_id: exp.category_id, description: exp.description || "", amount: exp.amount || "", currency: exp.currency || "AFN", expense_date: exp.expense_date || new Date().toISOString().slice(0, 10), payee: exp.payee || "", reference: exp.reference || "" });
  const [err, setErr] = useState<any>(null);
  return <Modal title={isEdit ? t("edit") : `+ ${t("expense")}`} onClose={onClose}>
    {err && <Err e={err} />}
    <div className="form-grid">
      <Field label={t("category")}><MdSelect resource="expense-categories" value={f.category_id} onChange={(v) => setF({ ...f, category_id: v })} /></Field>
      <Field label={t("description")} required><input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} required /></Field>
      <Field label={t("amount")} required><input type="number" min={0.01} step="any" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required /></Field>
      <Field label={t("currency")} required><select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}><option>AFN</option><option>USD</option><option>EUR</option></select></Field>
      <Field label={t("expenseDate")}><input type="date" value={f.expense_date} onChange={(e) => setF({ ...f, expense_date: e.target.value })} /></Field>
      <Field label={t("payee")}><input value={f.payee} onChange={(e) => setF({ ...f, payee: e.target.value })} /></Field>
      <Field label={t("reference")}><input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
    </div>
    <div className="form-actions">
      <button className="btn primary" onClick={async () => {
        try {
          if (isEdit) await api.put(`/expenses/${exp.id}`, f);
          else await api.post("/expenses", f);
          onSaved();
        } catch (e) { setErr(e); }
      }}>{t("save")}</button>
      <button className="btn" onClick={onClose}>{t("cancel")}</button>
    </div>
  </Modal>;
}
