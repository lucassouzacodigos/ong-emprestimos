import { ArrowDownLeft, ArrowUpRight, Boxes, HeartHandshake } from 'lucide-react'
import { Link } from 'react-router-dom'

export function HomePage() {
  return (
    <div className="home-page">
      <section className="welcome-panel">
        <div className="welcome-panel__icon" aria-hidden="true">
          <HeartHandshake size={22} />
        </div>
        <p className="eyebrow">GESTÃO DE EMPRÉSTIMOS</p>
        <h1>Cuidar também é compartilhar.</h1>
        <p className="welcome-panel__copy">
          Um jeito simples de acompanhar os equipamentos e apoiar quem precisa.
        </p>
      </section>

      <section className="home-actions" aria-label="Ações principais">
        <Link className="action-card action-card--lend" to="/emprestar">
          <span className="action-card__icon"><ArrowUpRight size={24} /></span>
          <span className="action-card__text">
            <strong>Emprestar</strong>
            <small>Registrar a saída de itens para um cliente</small>
          </span>
          <span className="action-card__arrow" aria-hidden="true">→</span>
        </Link>
        <Link className="action-card action-card--return" to="/devolver">
          <span className="action-card__icon"><ArrowDownLeft size={24} /></span>
          <span className="action-card__text">
            <strong>Devolver</strong>
            <small>Encontrar um cliente e registrar devoluções</small>
          </span>
          <span className="action-card__arrow" aria-hidden="true">→</span>
        </Link>
      </section>

      <Link className="inventory-shortcut" to="/itens">
        <span className="inventory-shortcut__icon"><Boxes size={20} /></span>
        <span>
          <strong>Gerenciar itens</strong>
          <small>Atualize o catálogo e as quantidades disponíveis</small>
        </span>
        <span className="inventory-shortcut__arrow" aria-hidden="true">→</span>
      </Link>
      <p className="home-footnote">Cada empréstimo ajuda a fazer um cuidado chegar mais longe.</p>
    </div>
  )
}
