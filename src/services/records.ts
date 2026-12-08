import {
  Timestamp,
  collection,
  doc,
  endAt,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  startAt,
  where,
  type DocumentData,
} from 'firebase/firestore'
import { db } from '../firebase'
import { isValidCpf, normalizeCpf, normalizeSearch } from '../lib/format'
import type { Client, InventoryItem, LoanLine, LoanRecord } from '../types'

function requireDb() {
  if (!db) {
    throw new Error('A configuração do Firebase está incompleta.')
  }
  return db
}

function clientFromData(id: string, data: DocumentData): Client {
  return { id, ...data } as Client
}

function itemFromData(id: string, data: DocumentData): InventoryItem {
  return { id, ...data } as InventoryItem
}

function loanFromData(id: string, data: DocumentData): LoanRecord {
  return { id, ...data } as LoanRecord
}

export async function searchClients(value: string): Promise<Client[]> {
  const firestore = requireDb()
  const term = value.trim()

  if (!term) {
    return []
  }

  const digits = normalizeCpf(term)
  const isCpfSearch = digits.length > 0 && !/[a-zA-ZÀ-ÿ]/.test(term)

  if (isCpfSearch && digits.length === 11) {
    const result = await getDoc(doc(firestore, 'clients', digits))
    return result.exists() ? [clientFromData(result.id, result.data())] : []
  }

  const searchField = isCpfSearch ? 'cpfSearch' : 'nameSearch'
  const prefix = isCpfSearch ? digits : normalizeSearch(term)
  const results = await getDocs(
    query(
      collection(firestore, 'clients'),
      orderBy(searchField),
      startAt(prefix),
      endAt(`${prefix}\uf8ff`),
      limit(15),
    ),
  )

  return results.docs.map((result) => clientFromData(result.id, result.data()))
}

export async function createClient(input: {
  name: string
  cpf: string
  phone: string
}) {
  const firestore = requireDb()
  const name = input.name.trim()
  const cpf = normalizeCpf(input.cpf)

  if (!name) {
    throw new Error('Informe o nome do cliente.')
  }
  if (!isValidCpf(cpf)) {
    throw new Error('Informe um CPF válido.')
  }

  const clientRef = doc(firestore, 'clients', cpf)
  await runTransaction(firestore, async (transaction) => {
    const existing = await transaction.get(clientRef)
    if (existing.exists()) {
      throw new Error('Já existe um cliente cadastrado com este CPF.')
    }

    transaction.set(clientRef, {
      cpf,
      cpfSearch: cpf,
      name,
      nameSearch: normalizeSearch(name),
      phone: input.phone.trim(),
      createdAt: Timestamp.now(),
    })
  })

  const result = await getDoc(clientRef)
  return clientFromData(result.id, result.data() ?? {})
}

export async function listItems(includeInactive = false): Promise<InventoryItem[]> {
  const firestore = requireDb()
  const results = await getDocs(
    query(collection(firestore, 'items'), orderBy('nameSearch')),
  )
  const items = results.docs.map((result) => itemFromData(result.id, result.data()))
  return includeInactive ? items : items.filter((item) => item.active)
}

export async function saveItem(input: {
  id?: string
  name: string
  description: string
  totalQuantity: number
}) {
  const firestore = requireDb()
  const name = input.name.trim()
  const totalQuantity = input.totalQuantity

  if (!name) {
    throw new Error('Informe o nome do item.')
  }
  if (!Number.isSafeInteger(totalQuantity) || totalQuantity < 0) {
    throw new Error('A quantidade deve ser um número inteiro igual ou maior que zero.')
  }

  const itemRef = input.id
    ? doc(firestore, 'items', input.id)
    : doc(collection(firestore, 'items'))
  const now = Timestamp.now()

  await runTransaction(firestore, async (transaction) => {
    const existing = input.id ? await transaction.get(itemRef) : null
    if (input.id && !existing?.exists()) {
      throw new Error('Este item não foi encontrado.')
    }

    const oldData = existing?.data()
    const alreadyLoaned = oldData
      ? oldData.totalQuantity - oldData.availableQuantity
      : 0
    if (totalQuantity < alreadyLoaned) {
      throw new Error(
        `Não é possível reduzir o estoque abaixo das ${alreadyLoaned} unidades atualmente emprestadas.`,
      )
    }

    transaction.set(
      itemRef,
      {
        name,
        nameSearch: normalizeSearch(name),
        description: input.description.trim(),
        totalQuantity,
        availableQuantity: totalQuantity - alreadyLoaned,
        active: oldData?.active ?? true,
        createdAt: oldData?.createdAt ?? now,
        updatedAt: now,
      },
      { merge: true },
    )
  })
}

export async function deactivateItem(itemId: string) {
  const firestore = requireDb()
  const itemRef = doc(firestore, 'items', itemId)

  await runTransaction(firestore, async (transaction) => {
    const item = await transaction.get(itemRef)
    if (!item.exists()) {
      throw new Error('Este item não foi encontrado.')
    }
    transaction.update(itemRef, { active: false, updatedAt: Timestamp.now() })
  })
}

export async function setItemActive(itemId: string, active: boolean) {
  const firestore = requireDb()
  await runTransaction(firestore, async (transaction) => {
    const itemRef = doc(firestore, 'items', itemId)
    const item = await transaction.get(itemRef)
    if (!item.exists()) {
      throw new Error('Este item não foi encontrado.')
    }
    transaction.update(itemRef, { active, updatedAt: Timestamp.now() })
  })
}

export async function getClientLoans(clientId: string): Promise<LoanRecord[]> {
  const firestore = requireDb()
  const results = await getDocs(
    query(collection(firestore, 'loans'), where('clientId', '==', clientId)),
  )
  return results.docs
    .map((result) => loanFromData(result.id, result.data()))
    .sort((left, right) => right.issuedAt.toMillis() - left.issuedAt.toMillis())
}

export async function createLoan(input: {
  clientId: string
  dueAt: string | null
  items: Array<{ itemId: string; quantity: number }>
  operatorEmail: string
}) {
  const firestore = requireDb()
  const groupedItems = new Map<string, number>()
  input.items.forEach(({ itemId, quantity }) => {
    groupedItems.set(itemId, (groupedItems.get(itemId) ?? 0) + quantity)
  })
  const selections = [...groupedItems].map(([itemId, quantity]) => ({ itemId, quantity }))
  if (selections.length === 0) {
    throw new Error('Adicione ao menos um item ao empréstimo.')
  }

  const loanRef = doc(collection(firestore, 'loans'))
  const clientRef = doc(firestore, 'clients', input.clientId)
  const itemRefs = selections.map((item) => doc(firestore, 'items', item.itemId))

  await runTransaction(firestore, async (transaction) => {
    const clientSnapshot = await transaction.get(clientRef)
    if (!clientSnapshot.exists()) {
      throw new Error('O cliente selecionado não foi encontrado.')
    }

    const itemSnapshots = await Promise.all(itemRefs.map((ref) => transaction.get(ref)))
    const lines: LoanLine[] = selections.map((selection, index) => {
      const snapshot = itemSnapshots[index]
      const data = snapshot.data()
      if (!snapshot.exists() || !data) {
        throw new Error('Um dos itens selecionados não foi encontrado.')
      }

      const item = itemFromData(snapshot.id, data)
      if (!item.active) {
        throw new Error(`${item.name} não está mais ativo para empréstimos.`)
      }
      if (!Number.isSafeInteger(selection.quantity) || selection.quantity < 1) {
        throw new Error('A quantidade de cada item deve ser maior que zero.')
      }
      if (item.availableQuantity < selection.quantity) {
        throw new Error(
          `Estoque insuficiente para ${item.name}. Disponíveis: ${item.availableQuantity}.`,
        )
      }

      return {
        itemId: item.id,
        itemName: item.name,
        quantity: selection.quantity,
        returnedQuantity: 0,
      }
    })

    const client = clientFromData(clientSnapshot.id, clientSnapshot.data())
    transaction.set(loanRef, {
      clientId: client.id,
      clientName: client.name,
      cpf: client.cpf,
      items: lines,
      issuedAt: Timestamp.now(),
      dueAt: input.dueAt || null,
      status: 'open',
      createdBy: input.operatorEmail,
    })

    itemSnapshots.forEach((snapshot, index) => {
      const data = snapshot.data()
      if (!data) {
        throw new Error('Um dos itens selecionados não foi encontrado.')
      }
      const item = itemFromData(snapshot.id, data)
      transaction.update(itemRefs[index], {
        availableQuantity: item.availableQuantity - selections[index].quantity,
        updatedAt: Timestamp.now(),
      })
    })
  })
}

export async function returnLoanItems(input: {
  loanId: string
  items: Array<{ itemId: string; quantity: number }>
  operatorEmail: string
}) {
  const firestore = requireDb()
  const groupedItems = new Map<string, number>()
  input.items.forEach(({ itemId, quantity }) => {
    groupedItems.set(itemId, (groupedItems.get(itemId) ?? 0) + quantity)
  })
  const selections = [...groupedItems].map(([itemId, quantity]) => ({ itemId, quantity }))
  if (selections.length === 0) {
    throw new Error('Informe a quantidade que será devolvida.')
  }

  const loanRef = doc(firestore, 'loans', input.loanId)
  const returnRef = doc(collection(firestore, 'loans', input.loanId, 'returns'))

  await runTransaction(firestore, async (transaction) => {
    const loanSnapshot = await transaction.get(loanRef)
    if (!loanSnapshot.exists()) {
      throw new Error('Este empréstimo não foi encontrado.')
    }
    const loan = loanFromData(loanSnapshot.id, loanSnapshot.data())
    if (loan.status !== 'open') {
      throw new Error('Este empréstimo já foi devolvido.')
    }

    const itemRefs = selections.map((selection) =>
      doc(firestore, 'items', selection.itemId),
    )
    const itemSnapshots = await Promise.all(itemRefs.map((ref) => transaction.get(ref)))
    const inventoryItems = itemSnapshots.map((snapshot) => {
      const data = snapshot.data()
      if (!snapshot.exists() || !data) {
        throw new Error('Um dos itens deste empréstimo não foi encontrado.')
      }
      return itemFromData(snapshot.id, data)
    })
    const updatedLines = loan.items.map((line) => ({ ...line }))
    const returnedItems: Array<{ itemId: string; itemName: string; quantity: number }> = []

    selections.forEach((selection, index) => {
      const line = updatedLines.find((candidate) => candidate.itemId === selection.itemId)
      const itemSnapshot = itemSnapshots[index]
      if (!line || !itemSnapshot.exists()) {
        throw new Error('Um dos itens deste empréstimo não foi encontrado.')
      }
      const outstanding = line.quantity - line.returnedQuantity
      if (
        !Number.isSafeInteger(selection.quantity) ||
        selection.quantity < 1 ||
        selection.quantity > outstanding
      ) {
        throw new Error(
          `A quantidade devolvida de ${line.itemName} deve ser entre 1 e ${outstanding}.`,
        )
      }

      line.returnedQuantity += selection.quantity
      returnedItems.push({
        itemId: line.itemId,
        itemName: line.itemName,
        quantity: selection.quantity,
      })
    })

    const returnedAt = Timestamp.now()
    const fullyReturned = updatedLines.every(
      (line) => line.returnedQuantity === line.quantity,
    )

    transaction.update(loanRef, {
      items: updatedLines,
      status: fullyReturned ? 'returned' : 'open',
      ...(fullyReturned ? { returnedAt } : {}),
    })
    inventoryItems.forEach((item, index) => {
      transaction.update(itemRefs[index], {
        availableQuantity: item.availableQuantity + selections[index].quantity,
        updatedAt: returnedAt,
      })
    })
    transaction.set(returnRef, {
      items: returnedItems,
      returnedAt,
      returnedBy: input.operatorEmail,
    })
  })
}

export async function returnAllClientLoans(clientId: string, operatorEmail: string) {
  const firestore = requireDb()
  const clientLoans = query(
    collection(firestore, 'loans'),
    where('clientId', '==', clientId),
  )
  const queriedLoans = await getDocs(clientLoans)
  const loanRefs = queriedLoans.docs.map((result) =>
    doc(firestore, 'loans', result.id),
  )

  await runTransaction(firestore, async (transaction) => {
    const loanSnapshots = await Promise.all(loanRefs.map((ref) => transaction.get(ref)))
    const openLoans = loanSnapshots
      .filter((snapshot) => snapshot.exists())
      .map((snapshot) => {
        const data = snapshot.data()
        if (!data) {
          throw new Error('Não foi possível ler um dos empréstimos.')
        }
        return loanFromData(snapshot.id, data)
      })
      .filter((loan) => loan.status === 'open')
    if (openLoans.length === 0) {
      throw new Error('Este cliente não tem itens pendentes de devolução.')
    }

    const itemQuantities = new Map<string, number>()
    openLoans.forEach((loan) => {
      loan.items.forEach((line) => {
        const outstanding = line.quantity - line.returnedQuantity
        if (outstanding > 0) {
          itemQuantities.set(
            line.itemId,
            (itemQuantities.get(line.itemId) ?? 0) + outstanding,
          )
        }
      })
    })

    const itemIds = [...itemQuantities.keys()]
    const itemRefs = itemIds.map((itemId) => doc(firestore, 'items', itemId))
    const itemSnapshots = await Promise.all(itemRefs.map((ref) => transaction.get(ref)))
    const returnedAt = Timestamp.now()

    openLoans.forEach((loan) => {
      const returnRef = doc(collection(firestore, 'loans', loan.id, 'returns'))
      transaction.update(doc(firestore, 'loans', loan.id), {
        items: loan.items.map((line) => ({ ...line, returnedQuantity: line.quantity })),
        status: 'returned',
        returnedAt,
      })
      transaction.set(returnRef, {
        items: loan.items
          .filter((line) => line.quantity > line.returnedQuantity)
          .map((line) => ({
            itemId: line.itemId,
            itemName: line.itemName,
            quantity: line.quantity - line.returnedQuantity,
          })),
        returnedAt,
        returnedBy: operatorEmail,
      })
    })

    itemSnapshots.forEach((snapshot, index) => {
      const data = snapshot.data()
      if (!snapshot.exists() || !data) {
        throw new Error('Um dos itens emprestados não foi encontrado no estoque.')
      }
      const item = itemFromData(snapshot.id, data)
      transaction.update(itemRefs[index], {
        availableQuantity: item.availableQuantity + (itemQuantities.get(item.id) ?? 0),
        updatedAt: returnedAt,
      })
    })
  })
}
