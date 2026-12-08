import { useEffect, useState } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { ClientLookup } from '../components/ClientLookup'
import { formatCpf, formatDate, timestampToDate } from '../lib/format'
import { getClientLoans, returnAllClientLoans, returnLoanItems } from '../services/records'
import type { Client, LoanRecord } from '../types'

interface ReturnsPageProps {
  operatorEmail: string
}

export function ReturnsPage({ operatorEmail }: ReturnsPageProps) {
  const [client, setClient] = useState<Client | null>(null)
  const [loans, setLoans] = useState<LoanRecord[]>([])
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [loadedClientId, setLoadedClientId] = useState<string | null>(null)
  const [activeAction, setActiveAction] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const loading = Boolean(client && client.id !== loadedClientId)

  useEffect(() => {
    if (!client) {
      return
    }
    let active = true
    void getClientLoans(client.id)
      .then((records) => {
        if (active) {
          setLoans(records)
          setQuantities({})
          setLoadedClientId(client.id)
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : 'Não foi possível carregar os empréstimos.')
        }
      })
      .finally(() => {
        if (active) setLoadedClientId(client.id)
      })
    return () => { active = false }
  }, [client])

  async function refreshLoans(clientId: string) {
    setLoans(await getClientLoans(clientId))
    setQuantities({})
  }

  async function handleReturn(
    loan: LoanRecord,
    items: Array<{ itemId: string; quantity: number }>,
    actionKey: string,
  ) {
    setError('')
    setSuccess('')
    setActiveAction(actionKey)
    try {
      await returnLoanItems({ loanId: loan.id, items, operatorEmail })
      setSuccess('Devolução registrada e estoque atualizado.')
      if (client) await refreshLoans(client.id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível registrar a devolução.')
    } finally {
      setActiveAction('')
    }
  }

  const openLoans = loans.filter((loan) => loan.status === 'open')

  async function returnEverything() {
    if (!client) return
    const confirmed = window.confirm(
      `Confirmar a devolução de todos os itens pendentes de ${client.name}?`,
    )
    if (!confirmed) return
    setError('')
    setSuccess('')
    setActiveAction('all-clients')
    try {
      await returnAllClientLoans(client.id, operatorEmail)
      setSuccess('Todos os itens pendentes deste cliente foram devolvidos.')
      await refreshLoans(client.id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível registrar as devoluções.')
    } finally {
      setActiveAction('')
    }
  }

  return (
    <div className="page-stack">
      <header className="page-heading">
        <p className="eyebrow">OPERAÇÃO</p>
        <h1>Registrar devolução</h1>
        <p>Encontre o cliente para ver os itens que ainda estão emprestados.</p>
      </header>

      {error && <p className="message message--error" role="alert">{error}</p>}
      {success && <p className="message message--success" role="status"><Check size={17} />{success}</p>}

      <section className="panel">
        <div className="section-title">
          <span className="section-icon"><RotateCcw size={19} /></span>
          <div><h2>Localizar cliente</h2><p>Busque pelo nome ou CPF cadastrado.</p></div>
        </div>
        <ClientLookup onSelect={(value) => { setClient(value); setSuccess(''); setError('') }} />
      </section>

      {client && (
        <section className="returns-section">
          <div className="returns-heading">
            <div>
              <p className="eyebrow">EMPRÉSTIMOS EM ABERTO</p>
              <h2>{client.name}</h2>
              <p>CPF {formatCpf(client.cpf)}</p>
            </div>
            {openLoans.length > 0 && (
              <button
                className="button button--secondary"
                disabled={Boolean(activeAction)}
                onClick={() => void returnEverything()}
                type="button"
              >
                {activeAction === 'all-clients' ? 'Registrando...' : 'Devolver tudo'}
              </button>
            )}
          </div>

          {loading ? (
            <p className="empty-state">Carregando histórico...</p>
          ) : openLoans.length === 0 ? (
            <div className="empty-state">
              <Check size={24} />
              <span>Este cliente não tem itens pendentes de devolução.</span>
            </div>
          ) : (
            <div className="loan-list">
              {openLoans.map((loan) => (
                <article className="loan-card" key={loan.id}>
                  <header className="loan-card__header">
                    <div>
                      <span className="loan-date">Emprestado em {formatDate(timestampToDate(loan.issuedAt))}</span>
                      <small>{loan.dueAt ? `Previsão de devolução: ${formatDate(new Date(`${loan.dueAt}T12:00:00`))}` : 'Sem previsão de devolução'}</small>
                    </div>
                    <span className="status-pill">Em aberto</span>
                  </header>
                  <div className="return-lines">
                    {loan.items
                      .filter((line) => line.quantity > line.returnedQuantity)
                      .map((line) => {
                        const outstanding = line.quantity - line.returnedQuantity
                        const key = `${loan.id}:${line.itemId}`
                        const amount = quantities[key] ?? outstanding
                        return (
                          <div className="return-line" key={line.itemId}>
                            <div className="return-line__details">
                              <strong>{line.itemName}</strong>
                              <span>{outstanding} unidade(s) pendente(s)</span>
                            </div>
                            <label className="return-quantity">
                              <span className="sr-only">Quantidade a devolver de {line.itemName}</span>
                              <input
                                max={outstanding}
                                min={1}
                                onChange={(event) =>
                                  setQuantities((current) => ({
                                    ...current,
                                    [key]: Number(event.target.value),
                                  }))
                                }
                                type="number"
                                value={amount}
                              />
                            </label>
                            <button
                              className="button button--secondary button--small"
                              disabled={Boolean(activeAction)}
                              onClick={() =>
                                void handleReturn(
                                  loan,
                                  [{ itemId: line.itemId, quantity: amount }],
                                  key,
                                )
                              }
                              type="button"
                            >
                              Devolver
                            </button>
                          </div>
                        )
                      })}
                  </div>
                  <button
                    className="text-button return-all-loan"
                    disabled={Boolean(activeAction)}
                    onClick={() =>
                          {
                            const confirmed = window.confirm(
                              `Confirmar a devolução de todos os itens deste empréstimo de ${loan.clientName}?`,
                            )
                            if (confirmed) {
                              void handleReturn(
                                loan,
                                loan.items
                                  .filter((line) => line.quantity > line.returnedQuantity)
                                  .map((line) => ({
                                    itemId: line.itemId,
                                    quantity: line.quantity - line.returnedQuantity,
                                  })),
                                `all-${loan.id}`,
                              )
                            }
                          }
                    }
                    type="button"
                  >
                    {activeAction === `all-${loan.id}` ? 'Registrando...' : 'Devolver todos os itens deste empréstimo'}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
