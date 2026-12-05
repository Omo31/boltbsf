import { useState, useMemo, useCallback } from 'react'

interface UsePaginationOptions {
  totalItems: number
  initialPageSize?: number
  initialPage?: number
}

interface UsePaginationReturn {
  currentPage: number
  pageSize: number
  totalPages: number
  startIndex: number
  endIndex: number
  setPage: (page: number) => void
  setPageSize: (size: number) => void
  nextPage: () => void
  prevPage: () => void
  canNextPage: boolean
  canPrevPage: boolean
  pageRange: number[]
}

export function usePagination({
  totalItems,
  initialPageSize = 10,
  initialPage = 1,
}: UsePaginationOptions): UsePaginationReturn {
  const [currentPage, setCurrentPage] = useState(initialPage)
  const [pageSize, setPageSizeState] = useState(initialPageSize)

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))

  const safeCurrentPage = Math.min(currentPage, totalPages)

  const startIndex = (safeCurrentPage - 1) * pageSize
  const endIndex = Math.min(startIndex + pageSize - 1, totalItems - 1)

  const setPage = useCallback(
    (page: number) => {
      setCurrentPage(Math.min(Math.max(1, page), totalPages))
    },
    [totalPages]
  )

  const setPageSize = useCallback((size: number) => {
    setPageSizeState(size)
    setCurrentPage(1)
  }, [])

  const nextPage = useCallback(() => {
    setCurrentPage((prev) => Math.min(prev + 1, totalPages))
  }, [totalPages])

  const prevPage = useCallback(() => {
    setCurrentPage((prev) => Math.max(prev - 1, 1))
  }, [])

  const canNextPage = safeCurrentPage < totalPages
  const canPrevPage = safeCurrentPage > 1

  const pageRange = useMemo(() => {
    const range: number[] = []
    const maxVisible = 5
    let start = safeCurrentPage - Math.floor(maxVisible / 2)
    let end = safeCurrentPage + Math.floor(maxVisible / 2)

    if (start < 1) {
      start = 1
      end = Math.min(maxVisible, totalPages)
    }

    if (end > totalPages) {
      end = totalPages
      start = Math.max(1, totalPages - maxVisible + 1)
    }

    for (let i = start; i <= end; i++) {
      range.push(i)
    }

    return range
  }, [safeCurrentPage, totalPages])

  return {
    currentPage: safeCurrentPage,
    pageSize,
    totalPages,
    startIndex,
    endIndex,
    setPage,
    setPageSize,
    nextPage,
    prevPage,
    canNextPage,
    canPrevPage,
    pageRange,
  }
}
