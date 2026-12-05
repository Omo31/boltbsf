import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Service, MeasurementUnit, DeliveryZone } from '../types/order'

interface ItemRow {
  key: string
  item_name: string
  quantity: string
  measurement_unit: string
  measurement_unit_id: string | null
  description: string
}

interface ServiceRow {
  key: string
  service_id: string
  service_name: string
  description: string
}

const STORAGE_KEY = 'custom_order_draft'

function newRow(): ItemRow {
  return {
    key: crypto.randomUUID(),
    item_name: '',
    quantity: '1',
    measurement_unit: '',
    measurement_unit_id: null,
    description: '',
  }
}

function newServiceRow(s: Service): ServiceRow {
  return {
    key: crypto.randomUUID(),
    service_id: s.id,
    service_name: s.name,
    description: '',
  }
}

export function CustomOrderForm() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [services, setServices] = useState<Service[]>([])
  const [units, setUnits] = useState<MeasurementUnit[]>([])
  const [zones, setZones] = useState<DeliveryZone[]>([])
  const [loadingLookups, setLoadingLookups] = useState(true)

  const [items, setItems] = useState<ItemRow[]>([newRow()])
  const [selectedServiceKeys, setSelectedServiceKeys] = useState<Set<string>>(new Set())
  const [serviceRows, setServiceRows] = useState<ServiceRow[]>([])
  const [deliveryLocation, setDeliveryLocation] = useState('')
  const [matchedZone, setMatchedZone] = useState<DeliveryZone | null>(null)
  const [requestedDate, setRequestedDate] = useState('')
  const [promoCode, setPromoCode] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)

  const fetchLookups = useCallback(async () => {
    const [svcRes, unitRes, zoneRes] = await Promise.all([
      supabase.from('services').select('*').eq('is_active', true).order('sort_order'),
      supabase.from('measurement_units').select('*').eq('is_active', true).order('sort_order'),
      supabase.from('delivery_zones').select('*').eq('is_active', true).order('sort_order'),
    ])
    if (svcRes.data) setServices(svcRes.data as Service[])
    if (unitRes.data) setUnits(unitRes.data as MeasurementUnit[])
    if (zoneRes.data) setZones(zoneRes.data as DeliveryZone[])
    setLoadingLookups(false)
  }, [])

  useEffect(() => { fetchLookups() }, [fetchLookups])

  // Load draft from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      try {
        const d = JSON.parse(saved)
        if (d.items?.length) setItems(d.items)
        if (d.serviceRows?.length) {
          setServiceRows(d.serviceRows)
          setSelectedServiceKeys(new Set(d.serviceRows.map((r: ServiceRow) => r.service_id)))
        }
        if (d.deliveryLocation) setDeliveryLocation(d.deliveryLocation)
        if (d.requestedDate) setRequestedDate(d.requestedDate)
        if (d.promoCode) setPromoCode(d.promoCode)
        if (d.notes) setNotes(d.notes)
      } catch { /* ignore parse errors */ }
    }
  }, [])

  // Auto-save draft to localStorage
  useEffect(() => {
    const draft = { items, serviceRows, deliveryLocation, requestedDate, promoCode, notes }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
  }, [items, serviceRows, deliveryLocation, requestedDate, promoCode, notes])

  // Match delivery zone
  useEffect(() => {
    if (!deliveryLocation.trim() || zones.length === 0) { setMatchedZone(null); return }
    const lower = deliveryLocation.toLowerCase()
    const match = zones.find(z => lower.includes(z.zone_name.toLowerCase()))
    setMatchedZone(match ?? null)
  }, [deliveryLocation, zones])

  const updateItem = (key: string, field: keyof ItemRow, value: string) => {
    setItems(prev => prev.map(r => {
      if (r.key !== key) return r
      if (field === 'measurement_unit') {
        const unit = units.find(u => u.unit_name === value)
        return { ...r, measurement_unit: value, measurement_unit_id: unit?.id ?? null }
      }
      return { ...r, [field]: value }
    }))
  }

  const addItem = () => setItems(prev => [...prev, newRow()])
  const removeItem = (key: string) => setItems(prev => prev.length > 1 ? prev.filter(r => r.key !== key) : prev)

  const toggleService = (svc: Service) => {
    setSelectedServiceKeys(prev => {
      const next = new Set(prev)
      if (next.has(svc.id)) {
        next.delete(svc.id)
        setServiceRows(rows => rows.filter(r => r.service_id !== svc.id))
      } else {
        next.add(svc.id)
        setServiceRows(rows => [...rows, newServiceRow(svc)])
      }
      return next
    })
  }

  const updateServiceRow = (key: string, value: string) => {
    setServiceRows(prev => prev.map(r => r.key === key ? { ...r, description: value } : r))
  }

  const clearDraft = () => {
    localStorage.removeItem(STORAGE_KEY)
    setItems([newRow()])
    setServiceRows([])
    setSelectedServiceKeys(new Set())
    setDeliveryLocation('')
    setRequestedDate('')
    setPromoCode('')
    setNotes('')
  }

  const validate = (): string | null => {
    const validItems = items.filter(i => i.item_name.trim())
    if (validItems.length === 0) return 'Please add at least one item.'
    for (const item of validItems) {
      if (!item.quantity || parseFloat(item.quantity) <= 0) return 'Each item needs a quantity greater than 0.'
      if (!item.measurement_unit) return 'Please select a measurement unit for each item.'
    }
    if (!deliveryLocation.trim()) return 'Please enter a delivery location.'
    if (!requestedDate) return 'Please choose a requested delivery date.'
    const chosen = new Date(requestedDate)
    const min = new Date(Date.now() + 24 * 60 * 60 * 1000)
    if (chosen < min) return 'Delivery date must be at least 24 hours from now.'
    return null
  }

  const handleSubmit = async () => {
    setError(null)
    const validationError = validate()
    if (validationError) { setError(validationError); return }

    if (!user) {
      navigate('/login', { state: { from: { pathname: '/' }, draftSaved: true } })
      return
    }

    setSubmitting(true)

    const validItems = items.filter(i => i.item_name.trim())
    const deliveryFee = matchedZone?.delivery_fee ?? 0
    const deliveryFeeStatus: 'auto' | 'to_be_quoted' = matchedZone ? 'auto' : 'to_be_quoted'

    // Check promo code if entered
    let promoCodeId: string | null = null
    if (promoCode.trim()) {
      const { data: promo, error: promoErr } = await supabase
        .from('promo_codes')
        .select('*')
        .eq('code', promoCode.trim().toUpperCase())
        .eq('is_active', true)
        .maybeSingle()
      if (promoErr || !promo) {
        setError('Invalid or expired promo code.')
        setSubmitting(false)
        return
      }
      promoCodeId = promo.id
    }

    const { data: quote, error: quoteErr } = await supabase
      .from('quotes')
      .insert({
        status: 'pending_review',
        delivery_location: deliveryLocation.trim(),
        delivery_zone_id: matchedZone?.id ?? null,
        delivery_fee: deliveryFee,
        delivery_fee_status: deliveryFeeStatus,
        requested_delivery_date: new Date(requestedDate).toISOString(),
        promo_code_id: promoCodeId,
        notes: notes.trim() || null,
      })
      .select()
      .single()

    if (quoteErr || !quote) {
      setError(quoteErr?.message ?? 'Could not submit your order. Please try again.')
      setSubmitting(false)
      return
    }

    // Insert items
    const itemInserts = validItems.map((item, idx) => ({
      quote_id: quote.id,
      item_name: item.item_name.trim(),
      quantity: parseFloat(item.quantity) || 0,
      measurement_unit: item.measurement_unit,
      measurement_unit_id: item.measurement_unit_id,
      description: item.description.trim() || null,
      sort_order: idx,
    }))

    const { error: itemsErr } = await supabase.from('quote_items').insert(itemInserts)
    if (itemsErr) {
      setError('Could not save your items. Please try again.')
      setSubmitting(false)
      return
    }

    // Insert services
    if (serviceRows.length > 0) {
      const svcInserts = serviceRows.map(r => ({
        quote_id: quote.id,
        service_id: r.service_id,
        service_name: r.service_name,
        description: r.description.trim() || null,
      }))
      const { error: svcErr } = await supabase.from('quote_services').insert(svcInserts)
      if (svcErr) {
        setError('Could not save selected services. Please try again.')
        setSubmitting(false)
        return
      }
    }

    clearDraft()
    setSuccess('Your custom order has been submitted! We will review it and send you a quote soon.')
    setSubmitting(false)
  }

  if (loadingLookups) {
    return (
      <div className="tab-panel">
        <div className="tab-panel__empty"><p>Loading order form...</p></div>
      </div>
    )
  }

  return (
    <div className="order-form">
      {success ? (
        <div className="order-form__success">
          <p>{success}</p>
          <button className="btn btn--primary" onClick={() => setSuccess(null)}>Submit another order</button>
        </div>
      ) : (
        <>
          {!user && (
            <div className="order-form__notice">
              <p>You can fill out the form now. When you submit, you'll be asked to sign in or create an account so we can send you a quote.</p>
            </div>
          )}

          {error && <p className="settings-error">{error}</p>}

          {/* Items Section */}
          <div className="order-form__section">
            <h3 className="order-form__section-title">Items</h3>
            <p className="order-form__section-hint">Add the food items you want to order.</p>
            {items.map((item, idx) => (
              <div key={item.key} className="order-form__item-row">
                <div className="order-form__item-num">{idx + 1}</div>
                <div className="order-form__item-fields">
                  <input
                    className="order-form__input"
                    placeholder="Item name (e.g. Fresh Snail)"
                    value={item.item_name}
                    onChange={e => updateItem(item.key, 'item_name', e.target.value)}
                  />
                  <div className="order-form__item-grid">
                    <input
                      className="order-form__input order-form__input--qty"
                      type="number"
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={e => updateItem(item.key, 'quantity', e.target.value)}
                      min="0"
                      step="0.01"
                    />
                    <select
                      className="order-form__input order-form__input--unit"
                      value={item.measurement_unit}
                      onChange={e => updateItem(item.key, 'measurement_unit', e.target.value)}
                    >
                      <option value="">Unit</option>
                      {units.map(u => <option key={u.id} value={u.unit_name}>{u.unit_name}</option>)}
                    </select>
                  </div>
                  <input
                    className="order-form__input"
                    placeholder="How do you want it? (e.g. cleaned, live, smoked)"
                    value={item.description}
                    onChange={e => updateItem(item.key, 'description', e.target.value)}
                  />
                </div>
                {items.length > 1 && (
                  <button className="order-form__remove-btn" onClick={() => removeItem(item.key)} aria-label="Remove item">✕</button>
                )}
              </div>
            ))}
            <button className="btn order-form__add-btn" onClick={addItem}>+ Add another item</button>
          </div>

          {/* Services Section */}
          {services.length > 0 && (
            <div className="order-form__section">
              <h3 className="order-form__section-title">Services</h3>
              <p className="order-form__section-hint">Select any additional services you need.</p>
              <div className="order-form__services">
                {services.map(svc => {
                  const selected = selectedServiceKeys.has(svc.id)
                  const row = serviceRows.find(r => r.service_id === svc.id)
                  return (
                    <div key={svc.id} className={`order-form__service-card ${selected ? 'order-form__service-card--selected' : ''}`}>
                      <button
                        type="button"
                        className="order-form__service-toggle"
                        onClick={() => toggleService(svc)}
                      >
                        <span className="order-form__service-check">{selected ? '✓' : '+'}</span>
                        <div className="order-form__service-info">
                          <span className="order-form__service-name">{svc.name}</span>
                          {svc.description && <span className="order-form__service-desc">{svc.description}</span>}
                        </div>
                      </button>
                      {selected && row && (
                        <input
                          className="order-form__input"
                          placeholder="How do you want this service done?"
                          value={row.description}
                          onChange={e => updateServiceRow(row.key, e.target.value)}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Delivery Section */}
          <div className="order-form__section">
            <h3 className="order-form__section-title">Delivery</h3>
            <div className="order-form__field">
              <label className="order-form__label">Delivery Location</label>
              <input
                className="order-form__input"
                placeholder="Enter your address or area (e.g. Lekki Phase 1, Lagos)"
                value={deliveryLocation}
                onChange={e => setDeliveryLocation(e.target.value)}
              />
              {matchedZone && (
                <p className="order-form__zone-match">
                  Delivery fee for {matchedZone.zone_name}: ₦{matchedZone.delivery_fee.toLocaleString()}
                </p>
              )}
              {!matchedZone && deliveryLocation.trim() && (
                <p className="order-form__zone-match order-form__zone-match--unmatched">
                  This area isn't in our preset zones. Delivery fee will be quoted by us.
                </p>
              )}
            </div>
            <div className="order-form__field">
              <label className="order-form__label">Requested Delivery Date</label>
              <input
                className="order-form__input"
                type="datetime-local"
                value={requestedDate}
                onChange={e => setRequestedDate(e.target.value)}
                min={new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16)}
              />
              <p className="order-form__hint">Must be at least 24 hours from now.</p>
            </div>
          </div>

          {/* Promo & Notes */}
          <div className="order-form__section">
            <div className="order-form__field">
              <label className="order-form__label">Promo Code (optional)</label>
              <input
                className="order-form__input order-form__input--promo"
                placeholder="Enter code"
                value={promoCode}
                onChange={e => setPromoCode(e.target.value.toUpperCase())}
              />
            </div>
            <div className="order-form__field">
              <label className="order-form__label">Additional Notes (optional)</label>
              <textarea
                className="order-form__input order-form__textarea"
                placeholder="Any special instructions or details about your order..."
                value={notes}
                onChange={e => setNotes(e.target.value)}
                rows={3}
              />
            </div>
          </div>

          <div className="order-form__actions">
            <button className="btn" onClick={clearDraft}>Clear Form</button>
            <button className="btn btn--primary" onClick={handleSubmit} disabled={submitting}>
              {submitting ? 'Submitting...' : user ? 'Submit Order Request' : 'Sign in to Submit'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
