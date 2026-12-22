import React, { useState } from 'react';
import { UserPlus, Phone, MessageSquare, Search, Edit2 } from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import { Client } from '../types';

export const ClientsView: React.FC = () => {
  const { clients, addClient, updateClient, workstationProfile } = useWorkshop();
  const isWorksiteReadOnly = workstationProfile === 'auxiliar_carpinteria';

  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingClientId, setEditingClientId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [taxId, setTaxId] = useState('');
  const [notes, setNotes] = useState('');
  const [visibleCount, setVisibleCount] = useState(24);

  const filteredClients = clients.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.company && c.company.toLowerCase().includes(q)) ||
      c.phone.includes(q)
    );
  });

  const displayedClients = searchQuery.trim()
    ? filteredClients
    : filteredClients.slice(0, visibleCount);

  const handleOpenNew = () => {
    setEditingClientId(null);
    setName('');
    setCompany('');
    setPhone('');
    setEmail('');
    setTaxId('');
    setNotes('');
    setShowModal(true);
  };

  const handleOpenEdit = (c: Client) => {
    setEditingClientId(c.id);
    setName(c.name);
    setCompany(c.company || '');
    setPhone(c.phone);
    setEmail(c.email);
    setTaxId(c.taxId || '');
    setNotes(c.notes || '');
    setShowModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;

    if (editingClientId) {
      updateClient(editingClientId, { name, company, phone, email, taxId, notes });
    } else {
      addClient({ name, company, phone, email, taxId, notes });
    }
    setShowModal(false);
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {isWorksiteReadOnly ? 'Datos de Obra y Entregas' : 'Clientes'}
          </h1>
          {isWorksiteReadOnly && (
            <p className="text-xs font-semibold text-orange-700 mt-0.5">
              Consulta de dirección, notas de obra y teléfono de entrega (solo lectura)
            </p>
          )}
        </div>

        {!isWorksiteReadOnly && (
          <button
            type="button"
            onClick={handleOpenNew}
            className="min-h-[42px] px-4 bg-[#179BAE] hover:bg-[#138495] text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <UserPlus className="w-4 h-4" />
            <span>Nuevo cliente</span>
          </button>
        )}
      </div>

      {/* Clean Search Bar */}
      <div className="relative w-full max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar cliente o teléfono..."
          className="w-full min-h-[42px] bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs focus:outline-none focus:border-slate-400"
        />
      </div>

      {/* Clean Client Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {displayedClients.map((client) => {
          const cleanPhone = client.phone.replace(/\D/g, '');
          const waUrl = `https://wa.me/${cleanPhone}`;

          return (
            <div
              key={client.id}
              className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 flex flex-col justify-between gap-3.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 text-sm truncate">{client.name}</h3>
                  {client.company && (
                    <p className="text-xs text-slate-500 truncate mt-0.5">{client.company}</p>
                  )}
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 font-mono mt-2">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{client.phone}</span>
                  </div>
                  {client.notes && (
                    <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{client.notes}</p>
                  )}
                </div>

                {!isWorksiteReadOnly && (
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(client)}
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 shrink-0"
                    aria-label="Editar cliente"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  {client.ordersCount || 0} órdenes
                </span>

                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3.5 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {!searchQuery.trim() && visibleCount < filteredClients.length && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + 24)}
            className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl"
          >
            Mostrar más ({displayedClients.length}/{filteredClients.length})
          </button>
        </div>
      )}

      {/* Client Modal */}
      {showModal && (
        <div
          onClick={() => setShowModal(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-slate-900">
                {editingClientId ? 'Editar cliente' : 'Nuevo cliente'}
              </h3>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 pb-24 sm:pb-6 space-y-3 text-xs">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nombre completo *"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5"
              />
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="WhatsApp / Teléfono *"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 font-mono"
              />
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Empresa (opcional)"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Correo (opcional)"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5"
              />
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notas (opcional)"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3"
              />
            </div>

            <div className="shrink-0 border-t border-slate-100 bg-white px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-500"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#179BAE] hover:bg-[#138495] text-white font-bold rounded-xl text-xs"
              >
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
