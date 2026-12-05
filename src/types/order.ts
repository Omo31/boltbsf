export type QuoteStatus =
  | 'draft'
  | 'pending_review'
  | 'pending_user_action'
  | 'quote_ready'
  | 'paid'
  | 'rejected'
  | 'expired'

export type DeliveryFeeStatus = 'auto' | 'to_be_quoted'

export type EditType = 'customer_edit' | 'admin_requote'

export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled'

export type LedgerType = 'income' | 'expense'

export type LedgerSource = 'order' | 'purchase_order' | 'manual_expense' | 'other'

export type PromoDiscountType = 'percentage' | 'flat'

export interface Service {
  id: string
  name: string
  description: string | null
  base_price: number
  is_active: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface MeasurementUnit {
  id: string
  unit_name: string
  is_active: boolean
  sort_order: number
  created_at: string
}

export interface DeliveryZone {
  id: string
  zone_name: string
  delivery_fee: number
  is_active: boolean
  sort_order: number
  created_at: string
}

export interface PromoCode {
  id: string
  code: string
  description: string | null
  discount_type: PromoDiscountType
  discount_value: number
  max_uses: number | null
  use_count: number
  expires_at: string | null
  is_active: boolean
  created_at: string
}

export interface AppSettings {
  id: number
  tax_rate: number
  quote_expiry_days: number
  service_charge: number
  currency: string
  updated_at: string
}

export interface QuoteItem {
  id: string
  quote_id: string
  item_name: string
  quantity: number
  measurement_unit: string
  measurement_unit_id: string | null
  description: string | null
  unit_price: number | null
  total_price: number | null
  sort_order: number
  created_at: string
}

export interface QuoteService {
  id: string
  quote_id: string
  service_id: string | null
  service_name: string
  description: string | null
  unit_price: number | null
  total_price: number | null
  created_at: string
}

export interface QuoteEditHistory {
  id: string
  quote_id: string
  edited_by: string
  edit_number: number
  edit_type: EditType
  summary: string | null
  created_at: string
}

export interface QuoteMessage {
  id: string
  quote_id: string
  sender_id: string
  sender_role: 'customer' | 'admin'
  message: string
  created_at: string
}

export interface Quote {
  id: string
  user_id: string
  status: QuoteStatus
  delivery_location: string | null
  delivery_zone_id: string | null
  delivery_fee: number | null
  delivery_fee_status: DeliveryFeeStatus
  requested_delivery_date: string | null
  service_charge: number
  tax_rate: number
  promo_code_id: string | null
  discount_amount: number
  items_subtotal: number
  services_subtotal: number
  grand_total: number
  notes: string | null
  edit_count: number
  accepted_at: string | null
  accepted_cancelled: boolean
  rejected_at: string | null
  expired_at: string | null
  created_at: string
  updated_at: string
}

export interface QuoteWithDetails extends Quote {
  items: QuoteItem[]
  services: QuoteService[]
  edit_history: QuoteEditHistory[]
  messages: QuoteMessage[]
}

export interface Order {
  id: string
  quote_id: string
  user_id: string
  status: OrderStatus
  total_amount: number
  delivery_location: string | null
  requested_delivery_date: string | null
  payment_reference: string | null
  paid_at: string | null
  delivered_at: string | null
  created_at: string
  updated_at: string
}

export interface OrderStatusHistory {
  id: string
  order_id: string
  previous_status: string | null
  new_status: OrderStatus
  changed_by: string
  notes: string | null
  created_at: string
}

export interface TransactionLedger {
  id: string
  type: LedgerType
  source: LedgerSource
  reference_id: string | null
  amount: number
  description: string | null
  recorded_by: string | null
  created_at: string
}
