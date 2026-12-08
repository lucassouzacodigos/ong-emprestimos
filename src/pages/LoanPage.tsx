import { useEffect, useMemo, useState } from 'react'
import { Check, Minus, Plus, Search, ShoppingBag } from 'lucide-react'
import { ClientLookup } from '../components/ClientLookup'
import { listItems, createLoan } from '../services/records'
import type { Client, InventoryItem } from '../types'

interface LoanPageProps {
  operatorEmail: string
}

export function LoanPage({ operatorEmail }: LoanPageProps) {
  const [client, setClient] = useState<Client | null>(null)
  const [items, setItems] = useState<InventoryItem[]>([])
  const [cart, setCart] = useState<Record<string, number>>({})
  const [dueAt, setDueAt] = useState('')
  const [filter, setFilter] = useState('')
  const [loadingItems, setLoadingItems] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function loadItems() {
    try {
      setItems(await listItems())
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível carregar o estoque.')
    } finally {
      setLoadingItems(false)
    }
  }

  async function refreshItems() {
    setLoadingItems(true)
    await loadItems()
  }

  useEffect(() => {
    let active = true
    void listItems()
      .then((records) => {
        if (active) setItems(records)
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : 'Não foi possível carregar o estoque.')
        }
      })
      .finally(() => {
        if (active) setLoadingItems(false)
      })
    return () => { active = false }
  }, [])

  const visibleItems = useMemo(() => {
    const search = filter.trim().toLocaleLowerCase('pt-BR')
    return items.filter(
      (item) =>
        item.availableQuantity > 0 &&
        (!search ||
          item.name.toLocaleLowerCase('pt-BR').includes(search) ||
          item.description.toLocaleLowerCase('pt-BR').includes(search)),
    )
  }, [filter, items])

  const selectedItems = items.filter((item) => (cart[item.id] ?? 0) > 0)
  const selectedCount = Object.values(cart).reduce((total, amount) => total + amount, 0)

  function changeQuantity(item: InventoryItem, delta: number) {
    setCart((current) => {
      const next = Math.max(0, Math.min(item.availableQuantity, (current[item.id] ?? 0) + delta))
      return { ...current, [item.id]: next }
    })
  }

  async function handleSubmit() {
    setError('')
    setSuccess('')
    if (!client) {
      setError('Selecione um cliente antes de confirmar o empréstimo.')
      return
    }
    setSaving(true)
    try {
      await createLoan({
        clientId: client.id,
        dueAt: dueAt || null,
        items: selectedItems.map((item) => ({ itemId: item.id, quantity: cart[item.id] })),
        operatorEmail,
      })
      setSuccess(`Empréstimo registrado para ${client.name}.`)
      setClient(null)
      setCart({})
      setDueAt('')
      await refreshItems()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível registrar o empréstimo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page-stack">
      <header className="page-heading">
        <p className="eyebrow">OPERAÇÃO</p>
        <h1>Novo empréstimo</h1>
        <p>Selecione o cliente e os itens que serão levados.</p>
      </header>

      {error && <p className="message message--error" role="alert">{error}</p>}
      {success && <p className="message message--success" role="status"><Check size={17} />{success}</p>}

      <div className="operation-layout">
        <div className="operation-main">
          <section className="panel">
            <div className="section-title">
              <span className="step-number">1</span>
              <div><h2>Quem vai receber?</h2><p>O cliente precisa estar cadastrado.</p></div>
            </div>
            <ClientLookup allowCreate onSelect={setClient} />
          </section>

          <section className="panel">
            <div className="section-title">
              <span className="step-number">2</span>
              <div><h2>Escolha os itens</h2><p>A quantidade disponível é atualizada ao confirmar.</p></div>
            </div>
            <label className="field item-filter">
              <span className="sr-only">Filtrar itens</span>
              <span className="search-input-wrap">
                <Search size={18} aria-hidden="true" />
                <input
                  onChange={(event) => setFilter(event.target.value)}
                  placeholder="Buscar item..."
                  value={filter}
                />
              </span>
            </label>
            {loadingItems ? (
              <p className="empty-state">Carregando itens...</p>
            ) : visibleItems.length === 0 ? (
              <div className="empty-state">
                <ShoppingBag size={24} />
                <span>{items.length ? 'Nenhum item disponível corresponde à busca.' : 'Cadastre itens para começar a emprestar.'}</span>
              </div>
            ) : (
              <div className="available-items">
                {visibleItems.map((item) => (
                  <div className="available-item" key={item.id}>
                    <span className="available-item__icon"><ShoppingBag size={18} /></span>
                    <span className="available-item__details">
                      <strong>{item.name}</strong>
                      <small>{item.description || 'Equipamento de empréstimo'}</small>
                    </span>
                    <span className="stock-label">{item.availableQuantity} disp.</span>
                    <div className="quantity-control">
                      <button
                        aria-label={`Remover uma unidade de ${item.name}`}
                        className="icon-button"
                        disabled={!cart[item.id]}
                        onClick={() => changeQuantity(item, -1)}
                        type="button"
                      ><Minus size={16} /></button>
                      <span>{cart[item.id] ?? 0}</span>
                      <button
                        aria-label={`Adicionar uma unidade de ${item.name}`}
                        className="icon-button"
                        disabled={(cart[item.id] ?? 0) >= item.availableQuantity}
                        onClick={() => changeQuantity(item, 1)}
                        type="button"
                      ><Plus size={16} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="panel loan-summary">
          <div className="section-title">
            <span className="step-number">3</span>
            <div><h2>Revisar empréstimo</h2><p>Confira antes de confirmar.</p></div>
          </div>
          {client ? (
            <div className="summary-client">
              <span>CLIENTE</span>
              <strong>{client.name}</strong>
            </div>
          ) : (
            <p className="summary-placeholder">Selecione um cliente para continuar.</p>
          )}

          <div className="summary-lines">
            {selectedItems.length === 0 ? (
              <p className="summary-placeholder">Nenhum item selecionado.</p>
            ) : selectedItems.map((item) => (
              <div className="summary-line" key={item.id}>
                <span>{item.name}<small>{cart[item.id]} unidade(s)</small></span>
                <strong>{cart[item.id]}</strong>
              </div>
            ))}
          </div>

          <label className="field due-date-field">
            <span>Previsão de devolução <small>(opcional)</small></span>
            <input onChange={(event) => setDueAt(event.target.value)} type="date" value={dueAt} />
          </label>
          <button
            className="button button--primary button--wide"
            disabled={saving || !client || selectedCount === 0}
            onClick={() => void handleSubmit()}
            type="button"
          >
            {saving ? 'Registrando...' : 'Confirmar empréstimo'}
          </button>
          <p className="summary-note">O estoque só é atualizado depois da confirmação.</p>
        </aside>
      </div>
    </div>
  )
}
