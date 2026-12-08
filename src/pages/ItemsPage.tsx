import { useEffect, useState, type FormEvent } from 'react'
import { Archive, Check, PackagePlus, Pencil, RotateCcw } from 'lucide-react'
import { deactivateItem, listItems, saveItem, setItemActive } from '../services/records'
import type { InventoryItem } from '../types'

const emptyForm = { name: '', description: '', totalQuantity: 1 }

export function ItemsPage() {
  const [items, setItems] = useState<InventoryItem[]>([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [showInactive, setShowInactive] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function loadItems() {
    try {
      setItems(await listItems(true))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível carregar os itens.')
    } finally {
      setLoading(false)
    }
  }

  async function refresh() {
    setLoading(true)
    await loadItems()
  }

  useEffect(() => {
    let active = true
    void listItems(true)
      .then((records) => {
        if (active) setItems(records)
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : 'Não foi possível carregar os itens.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  function startEditing(item: InventoryItem) {
    setEditingId(item.id)
    setForm({
      name: item.name,
      description: item.description,
      totalQuantity: item.totalQuantity,
    })
    setError('')
    setSuccess('')
  }

  function resetForm() {
    setEditingId(null)
    setForm(emptyForm)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      await saveItem({ ...form, id: editingId ?? undefined })
      setSuccess(editingId ? 'Item atualizado.' : 'Item cadastrado.')
      resetForm()
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível salvar o item.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(item: InventoryItem) {
    setError('')
    setSuccess('')
    try {
      if (item.active) {
        await deactivateItem(item.id)
        setSuccess(`${item.name} foi arquivado. O histórico de empréstimos foi preservado.`)
      } else {
        await setItemActive(item.id, true)
        setSuccess(`${item.name} voltou a ficar disponível para empréstimos.`)
      }
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível atualizar o item.')
    }
  }

  const visibleItems = items.filter((item) => showInactive || item.active)

  return (
    <div className="page-stack">
      <header className="page-heading page-heading--split">
        <div>
          <p className="eyebrow">CADASTRO</p>
          <h1>Itens</h1>
          <p>Organize o catálogo e acompanhe as quantidades doadas à ONG.</p>
        </div>
        <span className="heading-count"><PackagePlus size={18} />{items.filter((item) => item.active).length} ativos</span>
      </header>

      {error && <p className="message message--error" role="alert">{error}</p>}
      {success && <p className="message message--success" role="status"><Check size={17} />{success}</p>}

      <div className="items-layout">
        <section className="panel item-form-panel">
          <div className="section-title">
            <span className="section-icon"><PackagePlus size={19} /></span>
            <div>
              <h2>{editingId ? 'Editar item' : 'Novo item'}</h2>
              <p>{editingId ? 'Atualize os dados do equipamento.' : 'Adicione um equipamento ao catálogo.'}</p>
            </div>
          </div>
          <form className="form-grid" onSubmit={handleSubmit}>
            <label className="field form-grid__full">
              <span>Nome do item</span>
              <input
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="Ex.: Cadeira de rodas"
                required
                value={form.name}
              />
            </label>
            <label className="field form-grid__full">
              <span>Descrição <small>(opcional)</small></span>
              <textarea
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                placeholder="Tamanho, modelo ou observações úteis"
                rows={3}
                value={form.description}
              />
            </label>
            <label className="field form-grid__full">
              <span>Quantidade total</span>
              <input
                min={0}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    totalQuantity: event.target.value === '' ? 0 : Number(event.target.value),
                  }))
                }
                required
                type="number"
                value={form.totalQuantity}
              />
              <small className="field-hint">O sistema calcula automaticamente quantas unidades estão disponíveis.</small>
            </label>
            <div className="form-actions form-grid__full">
              <button className="button button--primary" disabled={saving} type="submit">
                {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Cadastrar item'}
              </button>
              {editingId && (
                <button className="button button--quiet" onClick={resetForm} type="button">Cancelar</button>
              )}
            </div>
          </form>
        </section>

        <section className="panel inventory-panel">
          <div className="section-title section-title--split">
            <div><h2>Estoque cadastrado</h2><p>Unidades disponíveis e emprestadas.</p></div>
            <label className="toggle-label">
              <input
                checked={showInactive}
                onChange={(event) => setShowInactive(event.target.checked)}
                type="checkbox"
              />
              <span>Mostrar arquivados</span>
            </label>
          </div>
          {loading ? (
            <p className="empty-state">Carregando estoque...</p>
          ) : visibleItems.length === 0 ? (
            <div className="empty-state"><Archive size={24} /><span>Nenhum item cadastrado ainda.</span></div>
          ) : (
            <div className="inventory-list">
              {visibleItems.map((item) => (
                <article className={`inventory-item${item.active ? '' : ' inventory-item--inactive'}`} key={item.id}>
                  <span className="inventory-item__icon"><Archive size={18} /></span>
                  <div className="inventory-item__main">
                    <strong>{item.name}</strong>
                    <small>{item.description || 'Sem descrição'}</small>
                    <div className="inventory-item__stock">
                      <span>{item.availableQuantity} disponíveis</span>
                      <span>{item.totalQuantity - item.availableQuantity} emprestados</span>
                      {!item.active && <span className="status-pill status-pill--muted">Arquivado</span>}
                    </div>
                  </div>
                  <div className="inventory-item__actions">
                    <button
                      aria-label={`Editar ${item.name}`}
                      className="icon-button"
                      onClick={() => startEditing(item)}
                      type="button"
                    ><Pencil size={16} /></button>
                    <button
                      aria-label={item.active ? `Arquivar ${item.name}` : `Reativar ${item.name}`}
                      className="icon-button"
                      onClick={() => void toggleActive(item)}
                      type="button"
                    >{item.active ? <Archive size={16} /> : <RotateCcw size={16} />}</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
