import type { Timestamp } from 'firebase/firestore'

export interface Client {
  id: string
  cpf: string
  cpfSearch: string
  name: string
  nameSearch: string
  phone: string
  createdAt: Timestamp
}

export interface InventoryItem {
  id: string
  name: string
  nameSearch: string
  description: string
  totalQuantity: number
  availableQuantity: number
  active: boolean
  createdAt: Timestamp
  updatedAt: Timestamp
}

export interface LoanLine {
  itemId: string
  itemName: string
  quantity: number
  returnedQuantity: number
}

export interface LoanRecord {
  id: string
  clientId: string
  clientName: string
  cpf: string
  items: LoanLine[]
  issuedAt: Timestamp
  dueAt: string | null
  status: 'open' | 'returned'
  returnedAt?: Timestamp
  createdBy: string
}
