// Aliases over the generated OpenAPI types (src/api/schema.d.ts, `npm run gen:api`). Never hand-write API shapes.
import type { components } from './schema'

export type Schemas = components['schemas']
export type Me = Schemas['app__modules__org__schemas__MeOut']
export type Branch = Schemas['BranchOut']
export type Employee = Schemas['EmployeeOut']
export type LoginIn = Schemas['LoginIn']
export type PasswordChangeIn = Schemas['PasswordChangeIn']
export type PinIn = Schemas['PinIn']
export type Register = Schemas['RegisterOut']
export type PayMethod = Schemas['MethodOut']
export type Session = Schemas['SessionOut']
export type SessionSummary = Schemas['SessionSummary']
export type Order = Schemas['OrderOut']
export type Debt = Schemas['DebtOut']
export type EscposOut = Schemas['EscposOut']
export type OrderStatus = Schemas['OrderStatus']
export type OrderLine = Schemas['OrderLineOut']
export type Payment = Schemas['PaymentOut']
export type Doctor = Schemas['DoctorOut']
export type Exam = Schemas['ExamOut']
export type ExamEye = Schemas['ExamEyeOut']
export type DiagnosisType = Schemas['DiagnosisType']
export type ExamIn = Schemas['ExamIn']
export type ExamUpdate = Schemas['ExamUpdate']
export type ExamEyeIn = Schemas['ExamEyeIn']
export type ExamStatus = Schemas['ExamStatus']
export type CustomerIn = Schemas['CustomerIn']
export type OrderIn = Schemas['OrderIn']
export type LineIn = Schemas['app__modules__pos__schemas__LineIn']
export type PayLine = Schemas['PayLine']
export type CashMoveIn = Schemas['CashMoveIn']
export type Variant = Schemas['VariantOut']
export type Customer = Schemas['CustomerOut']

export interface Page<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

// ---- stock
export type Location = Schemas['LocationOut']
export type Category = Schemas['app__modules__catalog__schemas__CategoryOut']
export type Quant = Schemas['QuantOut']
export type Move = Schemas['app__modules__inventory__schemas__MoveOut']
export type MoveType = Schemas['MoveType']
export type AdjustIn = Schemas['AdjustIn']
export type ScrapIn = Schemas['ScrapIn']
export type Count = Schemas['CountOut']
export type CountLine = Schemas['CountLineOut']
export type CountStatus = Schemas['CountStatus']
export type CountLineSet = Schemas['CountLineSet']
export type Transfer = Schemas['app__modules__inventory__schemas__TransferOut']
export type TransferIn = Schemas['app__modules__inventory__schemas__TransferIn']
export type TransferLineIn = Schemas['TransferLineIn']
export type TransferStatus = Schemas['TransferStatus']
export type TransferReceiveIn = Schemas['app__modules__inventory__schemas__ReceiveIn']
export type BranchRef = Schemas['BranchRef']

// ---- reports
export type SalesRow = Schemas['SalesRow']
export type AbcRow = Schemas['AbcRow']
export type DeadStockRow = Schemas['DeadStockRow']
export type ValuationRow = Schemas['ValuationRow']

// ---- org
export type Company = Schemas['CompanyOut']
// Savdo nuqtasi (back office)
export type ShiftRow = Schemas['SessionRow']
export type PaymentRow = Schemas['PaymentRow']
export type PaymentTotals = Schemas['PaymentTotals']
export type PosOverview = Schemas['PosOverview']
export type OverviewPeriod = Schemas['OverviewPeriod']
export type BranchFigures = Schemas['BranchFigures']
