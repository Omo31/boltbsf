import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import type { Quote, QuoteItem, QuoteService, AppSettings } from '../../types/order'

interface QuoteWithRelations extends Quote {
  profiles: { email: string; display_name: string | null } | null
  delivery_zones: { zone_name: string } | null
}

interface QuoteDetail extends QuoteWithRelations {
  quote_items: QuoteItem[]
  quote_services: QuoteService[]
}

export function QuotesPanel() {
  const [quotes, setQuotes] = useState<QuoteWithRelations[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedQuote, setSelectedQuote] = useState<QuoteDetail | null>(null)
  const [filterStatus, setFilterStatus] = useState<string>('all')

  const fetchQuotes = useCallback(async () => {
    setLoading(true)
    let query = supabase
      .from('quotes')
      .select(`
        *,
        profiles:profiles!quotes_user_profile_fkey(email, display_name),
        delivery_zones:delivery_zones!quotes_delivery_zone_id_fkey(zone_name)
      `)
      .order('created_at', { ascending: false })

    if (filterStatus !== 'all') {
      query = query.eq('status', filterStatus)
    }

    const { data, error: e } = await query
    if (e) { setError(e.message); setLoading(false); return }
    setQuotes((data ?? []) as unknown as QuoteWithRelations[])
    setLoading(false)
  }, [filterStatus])

  useEffect(() => { fetchQuotes() }, [fetchQuotes])

  const openDetail = async (quoteId: string) => {
    const { data, error: e } = await supabase
      .from('quotes')
      .select(`
        *,
        profiles:profiles!quotes_user_profile_fkey(email, display_name),
        delivery_zones:delivery_zones!quotes_delivery_zone_id_fkey(zone_name),
        quote_items(*),
        quote_services(*)
      `)
      .eq('id', quoteId)
      .single()
    if (e) { setError(e.message); return }
    setSelectedQuote(data as unknown as QuoteDetail)
  }

  if (selectedQuote) {
    return <QuoteDetailPanel quote={selectedQuote} onBack={() => { setSelectedQuote(null); fetchQuotes() }} />
  }

  return (
    <div className="quotes-panel">
      <div className="quotes-panel__header">
        <h3 className="settings-section__title">Quote Requests</h3>
        <select className="settings-form__input quotes-panel__filter" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="pending_review">Pending Review</option>
          <option value="pending_user_action">Pending Customer</option>
          <option value="quote_ready">Quote Ready</option>
          <option value="paid">Paid</option>
          <option value="rejected">Rejected</option>
          <option value="expired">Expired</option>
        </select>
      </div>
      {error && <p className="settings-error">{error}</p>}
      {loading ? <p className="settings-loading">Loading...</p> : (
        <div className="settings-table-wrap">
          <table className="settings-table">
            <thead><tr><th>Customer</th><th>Status</th><th>Items</th><th>Delivery</th><th>Grand Total</th><th>Created</th><th>Action</th></tr></thead>
            <tbody>
              {quotes.map(q => (
                <tr key={q.id}>
                  <td className="settings-table__name">{q.profiles?.display_name ?? q.profiles?.email ?? 'Unknown'}</td>
                  <td><span className={`quote-status quote-status--${q.status}`}>{q.status.replace(/_/g, ' ')}</span></td>
                  <td>{q.items_subtotal > 0 || q.services_subtotal > 0 ? `₦${(q.items_subtotal + q.services_subtotal).toLocaleString()}` : 'Not costed'}</td>
                  <td>{q.delivery_zones?.zone_name ?? q.delivery_location ?? '—'}</td>
                  <td>{q.grand_total > 0 ? `₦${q.grand_total.toLocaleString()}` : '—'}</td>
                  <td className="user-table__date-cell">{new Date(q.created_at).toLocaleDateString()}</td>
                  <td><button className="btn btn--sm" onClick={() => openDetail(q.id)}>Review</button></td>
                </tr>
              ))}
              {quotes.length === 0 && <tr><td colSpan={7} className="settings-table__empty">No quotes found.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function QuoteDetailPanel({ quote, onBack }: { quote: QuoteDetail; onBack: () => void }) {
  const [items, setItems] = useState<QuoteItem[]>(quote.quote_items ?? [])
  const [services, setServices] = useState<QuoteService[]>(quote.quote_services ?? [])
  const [serviceCharge, setServiceCharge] = useState(quote.service_charge.toString())
  const [deliveryFee, setDeliveryFee] = useState(quote.delivery_fee?.toString() ?? '')
  const [taxRate, setTaxRate] = useState(quote.tax_rate.toString())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [appSettings, setAppSettings] = useState<AppSettings | null>(null)

  useEffect(() => {
    supabase.from('app_settings').select('*').eq('id', 1).maybeSingle().then(({ data }) => {
      if (data) setAppSettings(data as AppSettings)
    })
  }, [])

  const updateItem = (id: string, field: keyof QuoteItem, value: string) => {
    setItems(prev => prev.map(i => {
      if (i.id !== id) return i
      const updated = { ...i, [field]: value === '' ? null : parseFloat(value) }
      if (field === 'unit_price' && updated.unit_price !== null) {
        updated.total_price = updated.unit_price * i.quantity
      }
      return updated
    }))
  }

  const updateService = (id: string, field: keyof QuoteService, value: string) => {
    setServices(prev => prev.map(s => {
      if (s.id !== id) return s
      const updated = { ...s, [field]: value === '' ? null : parseFloat(value) }
      if (field === 'unit_price' && updated.unit_price !== null) {
        updated.total_price = updated.unit_price
      }
      return updated
    }))
  }

  const itemsSubtotal = items.reduce((sum, i) => sum + (i.total_price ?? 0), 0)
  const servicesSubtotal = services.reduce((sum, s) => sum + (s.total_price ?? 0), 0)
  const sc = parseFloat(serviceCharge) || 0
  const df = parseFloat(deliveryFee) || 0
  const tax = (parseFloat(taxRate) || 0) / 100
  const subtotal = itemsSubtotal + servicesSubtotal + df + sc
  const taxAmount = subtotal * tax
  const grandTotal = subtotal + taxAmount

  const handleSaveCosting = async () => {
    setSaving(true); setError(null); setSuccess(null)

    for (const item of items) {
      const { error: e } = await supabase
        .from('quote_items')
        .update({ unit_price: item.unit_price, total_price: item.total_price })
        .eq('id', item.id)
      if (e) { setError(e.message); setSaving(false); return }
    }

    for (const svc of services) {
      const { error: e } = await supabase
        .from('quote_services')
        .update({ unit_price: svc.unit_price, total_price: svc.total_price })
        .eq('id', svc.id)
      if (e) { setError(e.message); setSaving(false); return }
    }

    const { error: e } = await supabase
      .from('quotes')
      .update({
        service_charge: sc,
        delivery_fee: df,
        tax_rate: parseFloat(taxRate) || 0,
        items_subtotal: itemsSubtotal,
        services_subtotal: servicesSubtotal,
        grand_total: grandTotal,
        status: 'pending_user_action',
      })
      .eq('id', quote.id)
    if (e) { setError(e.message); setSaving(false); return }

    setSaving(false)
    setSuccess('Costing saved and quote sent to customer for review.')
  }

  const handleStatusUpdate = async (status: string) => {
    setSaving(true); setError(null)
    const { error: e } = await supabase.from('quotes').update({ status }).eq('id', quote.id)
    setSaving(false)
    if (e) { setError(e.message); return }
    onBack()
  }

  const isCosting = quote.status === 'pending_review' || quote.status === 'pending_user_action'

  return (
    <div className="quote-detail">
      <button className="btn quote-detail__back" onClick={onBack}>← Back to Quotes</button>

      {error && <p className="settings-error">{error}</p>}
      {success && <p className="settings-success">{success}</p>}

      <div className="quote-detail__header">
        <div>
          <h3 className="settings-section__title">Quote for {quote.profiles?.display_name ?? quote.profiles?.email ?? 'Customer'}</h3>
          <p className="quote-detail__meta">Created {new Date(quote.created_at).toLocaleString()}</p>
          <p className="quote-detail__meta">Status: <span className={`quote-status quote-status--${quote.status}`}>{quote.status.replace(/_/g, ' ')}</span></p>
        </div>
      </div>

      {quote.notes && (
        <div className="quote-detail__notes">
          <strong>Customer Notes:</strong> {quote.notes}
        </div>
      )}

      {/* Items */}
      <div className="quote-detail__section">
        <h4 className="quote-detail__section-title">Items</h4>
        <div className="settings-table-wrap">
          <table className="settings-table">
            <thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Description</th><th>Unit Price (₦)</th><th>Total (₦)</th></tr></thead>
            <tbody>
              {items.map(item => (
                <tr key={item.id}>
                  <td className="settings-table__name">{item.item_name}</td>
                  <td>{item.quantity}</td>
                  <td>{item.measurement_unit}</td>
                  <td className="settings-table__desc">{item.description ?? '—'}</td>
                  <td>
                    {isCosting ? (
                      <input className="quote-detail__price-input" type="number" step="0.01" value={item.unit_price ?? ''} onChange={e => updateItem(item.id, 'unit_price', e.target.value)} placeholder="0" />
                    ) : (item.unit_price ?? 0).toLocaleString()}
                  </td>
                  <td>{(item.total_price ?? 0).toLocaleString()}</td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={6} className="settings-table__empty">No items.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Services */}
      {services.length > 0 && (
        <div className="quote-detail__section">
          <h4 className="quote-detail__section-title">Services</h4>
          <div className="settings-table-wrap">
            <table className="settings-table">
              <thead><tr><th>Service</th><th>Description</th><th>Price (₦)</th></tr></thead>
              <tbody>
                {services.map(svc => (
                  <tr key={svc.id}>
                    <td className="settings-table__name">{svc.service_name}</td>
                    <td className="settings-table__desc">{svc.description ?? '—'}</td>
                    <td>
                      {isCosting ? (
                        <input className="quote-detail__price-input" type="number" step="0.01" value={svc.unit_price ?? ''} onChange={e => updateService(svc.id, 'unit_price', e.target.value)} placeholder="0" />
                      ) : (svc.unit_price ?? 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Costing Summary */}
      <div className="quote-detail__section">
        <h4 className="quote-detail__section-title">Costing Summary</h4>
        <div className="quote-costing">
          <div className="quote-costing__row"><span>Items Subtotal</span><span>₦{itemsSubtotal.toLocaleString()}</span></div>
          <div className="quote-costing__row"><span>Services Subtotal</span><span>₦{servicesSubtotal.toLocaleString()}</span></div>
          <div className="quote-costing__row">
            <label>Delivery Fee (₦)</label>
            {isCosting ? (
              <input className="quote-detail__price-input" type="number" step="0.01" value={deliveryFee} onChange={e => setDeliveryFee(e.target.value)} placeholder="0" />
            ) : <span>₦{df.toLocaleString()}</span>}
          </div>
          <div className="quote-costing__row">
            <label>Service Charge (₦)</label>
            {isCosting ? (
              <input className="quote-detail__price-input" type="number" step="0.01" value={serviceCharge} onChange={e => setServiceCharge(e.target.value)} placeholder="0" />
            ) : <span>₦{sc.toLocaleString()}</span>}
          </div>
          <div className="quote-costing__row">
            <label>Tax Rate (%) {appSettings && <span className="quote-detail__hint">(default: {appSettings.tax_rate}%)</span>}</label>
            {isCosting ? (
              <input className="quote-detail__price-input" type="number" step="0.01" value={taxRate} onChange={e => setTaxRate(e.target.value)} placeholder="0" />
            ) : <span>{taxRate}%</span>}
          </div>
          <div className="quote-costing__row quote-costing__row--total"><span>Grand Total</span><span>₦{grandTotal.toLocaleString()}</span></div>
        </div>
      </div>

      {/* Delivery info */}
      <div className="quote-detail__section">
        <h4 className="quote-detail__section-title">Delivery Details</h4>
        <div className="quote-costing">
          <div className="quote-costing__row"><span>Location</span><span>{quote.delivery_location ?? '—'}</span></div>
          <div className="quote-costing__row"><span>Zone</span><span>{quote.delivery_zones?.zone_name ?? 'Custom / unmatched'}</span></div>
          <div className="quote-costing__row"><span>Fee Status</span><span>{quote.delivery_fee_status === 'auto' ? 'Auto-calculated' : 'To be quoted'}</span></div>
          <div className="quote-costing__row"><span>Requested Date</span><span>{quote.requested_delivery_date ? new Date(quote.requested_delivery_date).toLocaleString() : '—'}</span></div>
        </div>
      </div>

      {/* Actions */}
      {isCosting && (
        <div className="quote-detail__actions">
          <button className="btn btn--primary" onClick={handleSaveCosting} disabled={saving}>
            {saving ? 'Saving...' : 'Save Costing & Send to Customer'}
          </button>
        </div>
      )}

      {quote.status === 'pending_user_action' && (
        <div className="quote-detail__actions">
          <button className="btn btn--danger" onClick={() => handleStatusUpdate('rejected')} disabled={saving}>Reject Quote</button>
        </div>
      )}
    </div>
  )
}
