import { useState, type FormEvent } from 'react'
import { UserPlus } from 'lucide-react'
import { createClient, searchClients } from '../services/records'
import { formatCpf, isValidCpf } from '../lib/format'
import type { Client } from '../types'

interface ClientLookupProps {
  onSelect: (client: Client | null) => void
  allowCreate?: boolean
}

export function ClientLookup({ onSelect, allowCreate = false }: ClientLookupProps) {
  const [term, setTerm] = useState('')
  const [results, setResults] = useState<Client[]>([])
  const [selected, setSelected] = useState<Client | null>(null)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [name, setName] = useState('')
  const [cpf, setCpf] = useState('')
  const [phone, setPhone] = useState('')

  function chooseClient(client: Client | null) {
    setSelected(client)
    setResults([])
    setNotice('')
    onSelect(client)
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setLoading(true)
    try {
      const clients = await searchClients(term)
      setResults(clients)
      if (clients.length === 0) {
        setNotice('Nenhum cliente encontrado. Confira os dados ou cadastre-o.')
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível buscar clientes.')
    } finally {
      setLoading(false)
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setLoading(true)
    try {
      const client = await createClient({ name, cpf, phone })
      chooseClient(client)
      setShowCreateForm(false)
      setName('')
      setCpf('')
      setPhone('')
      setNotice('Cadastro criado e selecionado para este empréstimo.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível cadastrar o cliente.')
    } finally {
      setLoading(false)
    }
  }

  if (selected) {
    return (
      <div className="selected-client">
        <div className="selected-client__avatar" aria-hidden="true">
          {selected.name.charAt(0).toUpperCase()}
        </div>
        <div className="selected-client__details">
          <strong>{selected.name}</strong>
          <span>CPF {formatCpf(selected.cpf)}</span>
          {selected.phone && <span>{selected.phone}</span>}
        </div>
        <button className="button button--quiet" type="button" onClick={() => chooseClient(null)}>
          Trocar
        </button>
      </div>
    )
  }

  return (
    <div className="client-lookup">
      <form className="search-form" onSubmit={handleSearch}>
        <label className="field">
          <span>Buscar por nome ou CPF</span>
          <div className="search-input-wrap">
            <input
              autoComplete="off"
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Ex.: Maria Silva ou 123.456.789-00"
              value={term}
            />
            <button className="button button--primary" disabled={loading || !term.trim()} type="submit">
              {loading ? 'Buscando...' : 'Buscar'}
            </button>
          </div>
        </label>
      </form>

      {error && <p className="message message--error" role="alert">{error}</p>}
      {notice && <p className="message message--info" role="status">{notice}</p>}

      {results.length > 0 && (
        <div className="client-results" aria-label="Resultados da busca">
          {results.map((client) => (
            <button
              className="client-result"
              key={client.id}
              onClick={() => chooseClient(client)}
              type="button"
            >
              <span className="client-result__avatar" aria-hidden="true">
                {client.name.charAt(0).toUpperCase()}
              </span>
              <span className="client-result__text">
                <strong>{client.name}</strong>
                <small>CPF {formatCpf(client.cpf)}</small>
              </span>
              <span className="client-result__action">Selecionar</span>
            </button>
          ))}
        </div>
      )}

      {allowCreate && (
        <div className="create-client">
          <button
            className="button button--primary button--wide"
            onClick={() => {
              setShowCreateForm((shown) => !shown)
              setError('')
            }}
            type="button"
          >
            {!showCreateForm && <UserPlus size={17} aria-hidden="true" />}
            {showCreateForm ? 'Fechar cadastro' : 'Cadastrar novo cliente'}
          </button>
          {showCreateForm && (
            <form className="form-grid form-grid--compact" onSubmit={handleCreate}>
              <label className="field">
                <span>Nome completo</span>
                <input
                  autoComplete="name"
                  onChange={(event) => setName(event.target.value)}
                  required
                  value={name}
                />
              </label>
              <label className="field">
                <span>CPF</span>
                <input
                  autoComplete="off"
                  inputMode="numeric"
                  maxLength={14}
                  onChange={(event) => setCpf(formatCpf(event.target.value))}
                  placeholder="000.000.000-00"
                  required
                  value={cpf}
                />
                {cpf && !isValidCpf(cpf) && (
                  <small className="field-hint">Digite um CPF válido para continuar.</small>
                )}
              </label>
              <label className="field">
                <span>Telefone <small>(opcional)</small></span>
                <input
                  autoComplete="tel"
                  inputMode="tel"
                  onChange={(event) => setPhone(event.target.value)}
                  value={phone}
                />
              </label>
              <div className="form-actions form-grid__full">
                <button className="button button--secondary" disabled={loading} type="submit">
                  {loading ? 'Salvando...' : 'Salvar e selecionar cliente'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  )
}
