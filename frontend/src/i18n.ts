import { createContext, useContext, type ReactNode, createElement } from "react";
import { useState, useEffect } from "react";

// Localization resources (SRS 6.2). No hardcoded UI strings in components.
const en = {
  appName: "Repair Shop Management",
  login: "Sign in", register: "Create account", logout: "Sign out",
  email: "Email", password: "Password", fullName: "Full name",
  forgotPassword: "Forgot password?", resetPassword: "Reset password",
  newPassword: "New password", currentPassword: "Current password",
  changePassword: "Change password", send: "Send",
  selectBusiness: "Select a business", createBusiness: "Create business",
  businessName: "Business name", phone: "Phone", address: "Address",
  dashboard: "Dashboard", customers: "Customers", devices: "Devices",
  repairs: "Repair Orders", services: "Services", products: "Products",
  inventory: "Inventory", suppliers: "Suppliers", purchases: "Purchases",
  invoices: "Invoices", payments: "Payments", expenses: "Expenses",
  reports: "Reports", employees: "Employees", roles: "Roles",
  masterData: "Master Data", customFields: "Custom Fields",
  settings: "Settings", auditLog: "Audit Log", notifications: "Notifications",
  search: "Search", add: "Add", edit: "Edit", save: "Save", cancel: "Cancel",
  delete: "Delete", archive: "Archive", deactivate: "Deactivate",
  activate: "Activate", close: "Close", confirm: "Confirm",
  actions: "Actions", status: "Status", date: "Date", amount: "Amount",
  currency: "Currency", name: "Name", description: "Description",
  category: "Category", price: "Price", quantity: "Qty", total: "Total",
  subtotal: "Subtotal", discount: "Discount", tax: "Tax",
  balance: "Balance", paid: "Paid", notes: "Notes",
  loading: "Loading…", empty: "No records found.",
  error: "Something went wrong.", noPermission: "You don't have permission.",
  saveSuccess: "Saved successfully.",
  confirmArchive: "Archive this record? It will be hidden from lists.",
  confirmDelete: "Delete permanently? This cannot be undone.",
  // customers
  customer: "Customer", newCustomer: "New customer", altPhone: "Alt. phone",
  referenceCode: "Reference code", outstanding: "Outstanding",
  // devices
  device: "Device", brand: "Brand", model: "Model", serial: "Serial no.",
  imei: "IMEI", color: "Color", condition: "Condition",
  accessories: "Accessories", newDevice: "New device",
  // repairs
  repair: "Repair", orderNumber: "Order no.", reportedProblem: "Reported problem",
  diagnosis: "Diagnosis", technicalNotes: "Technical notes",
  workPerformed: "Work performed", testingResult: "Testing result",
  warranty: "Warranty", expectedCompletion: "Expected completion",
  estimatedCost: "Estimated cost", assignedTo: "Assigned technician",
  changeStatus: "Change status", assign: "Assign", addNote: "Add note",
  addService: "Add service", addPart: "Add part", deliver: "Deliver",
  receivedAt: "Received", timeline: "Timeline", parts: "Parts used",
  // inventory
  stock: "Stock", minStock: "Min. stock", lowStock: "Low stock",
  movements: "Movements", adjustment: "Adjustment", reason: "Reason",
  sku: "SKU", unit: "Unit", purchaseCost: "Purchase cost",
  sellingPrice: "Selling price", barcode: "Barcode",
  // purchases
  purchase: "Purchase", supplier: "Supplier", receive: "Receive",
  draft: "Draft", ordered: "Ordered",
  cancelled: "Cancelled", issued: "Issued",
  // invoices
  invoice: "Invoice", invoiceNumber: "Invoice no.", issue: "Issue",
  print: "Print", dueDate: "Due date", issueDate: "Issue date",
  lineItems: "Line items", unitPrice: "Unit price", kind: "Type",
  addPayment: "Add payment", paymentMethod: "Payment method",
  reference: "Reference", reverse: "Reverse", reversed: "Reversed",
  posted: "Posted",
  // expenses
  expense: "Expense", payee: "Payee", expenseDate: "Expense date",
  // employees
  member: "Member", role: "Role", permissions: "Permissions",
  inviteMember: "Add member", memberStatus: "Status", owner: "Owner",
  temporaryPassword: "Temporary password",
  // master data
  option: "Option", labelEn: "Label (EN)", labelFa: "Label (FA)",
  code: "Code", sortOrder: "Order", parent: "Parent",
  // custom fields
  fieldKey: "Field key", label: "Label", fieldType: "Type",
  required: "Required", options: "Options", entityType: "Entity",
  // reports
  financialReport: "Financial report", repairsReport: "Repairs report",
  inventoryReport: "Inventory report", customersReport: "Customers report",
  dateFrom: "From", dateTo: "To", revenue: "Revenue",
  paymentsReceived: "Payments received", expensesRecorded: "Expenses",
  outstandingBalances: "Outstanding balances", openOrders: "Open orders",
  ordersToday: "Orders today", topServices: "Top services",
  topParts: "Top parts", technicianWorkload: "Technician workload",
  totalCustomers: "Customers", totalDevices: "Devices",
  totalRepairs: "Repair orders", revenueLessExpenses:
    "Revenue less recorded expenses",
  // settings
  language: "Language", timezone: "Timezone", defaultCurrency: "Default currency",
  numbering: "Numbering", allowNegativeStock: "Allow negative stock",
  enforceSerial: "Enforce unique serial numbers",
  enforceImei: "Enforce unique IMEI", defaultTax: "Default tax %",
  // statuses
  received: "Received", waiting_diagnosis: "Waiting for Diagnosis",
  diagnosing: "Diagnosing", waiting_parts: "Waiting for Parts",
  in_progress: "In Progress", testing: "Testing", completed: "Completed",
  delivered: "Delivered", page: "Page", of: "of", next: "Next",
  previous: "Previous", uploadFile: "Upload file", download: "Download",
  viewAll: "View all", markAllRead: "Mark all read", customerSince: "Since",
  invoiced: "Invoiced", byStatus: "By status", overview: "Overview",
  placeholder: "Placeholder",
};

export type Lang = "en" | "fa";
const fa: typeof en = {
  appName: "سیستم مدیریت دوکان ترمیم",
  login: "ورود", register: "ایجاد حساب", logout: "خروج",
  email: "ایمیل", password: "رمز عبور", fullName: "نام کامل",
  forgotPassword: "رمز عبور را فراموش کردید؟", resetPassword: "بازنشانی رمز عبور",
  newPassword: "رمز عبور جدید", currentPassword: "رمز عبور فعلی",
  changePassword: "تغییر رمز عبور", send: "ارسال",
  selectBusiness: "انتخاب تجارت", createBusiness: "ایجاد تجارت",
  businessName: "نام تجارت", phone: "شماره تماس", address: "آدرس",
  dashboard: "داشبورد", customers: "مشتریان", devices: "دستگاه‌ها",
  repairs: "حواله‌های ترمیم", services: "خدمات", products: "محصولات",
  inventory: "موجودی", suppliers: "تامین‌کنندگان", purchases: "خریدها",
  invoices: "فاکتورها", payments: "پرداخت‌ها", expenses: "مصارف",
  reports: "گزارشات", employees: "کارمندان", roles: "نقش‌ها",
  masterData: "داده‌های اساسی", customFields: "فیلدهای اضافی",
  settings: "تنظیمات", auditLog: "ثبت رویدادها", notifications: "اطلاعیه‌ها",
  search: "جستجو", add: "افزودن", edit: "ویرایش", save: "ذخیره",
  cancel: "لغو", delete: "حذف", archive: "بایگانی",
  deactivate: "غیرفعال", activate: "فعال", close: "بستن",
  confirm: "تأیید", actions: "عملیات", status: "حالت", date: "تاریخ",
  amount: "مبلغ", currency: "واحد پول", name: "نام",
  description: "توضیحات", category: "کتگوری", price: "قیمت",
  quantity: "تعداد", total: "مجموع", subtotal: "جمع جزء",
  discount: "تخفیف", tax: "مالیه", balance: "بیلانس",
  paid: "پرداخت شده", notes: "یادداشت‌ها",
  loading: "در حال بارگذاری…", empty: "هیچ سابقه‌ای یافت نشد.",
  error: "مشکلی پیش آمد.", noPermission: "شما اجازه ندارید.",
  saveSuccess: "با موفقیت ذخیره شد.",
  confirmArchive: "این سابقه بایگانی شود؟",
  confirmDelete: "برای همیشه حذف شود؟",
  customer: "مشتری", newCustomer: "مشتری جدید", altPhone: "شماره دوم",
  referenceCode: "کود مرجع", outstanding: "باقیمانده",
  device: "دستگاه", brand: "برند", model: "مدل", serial: "سریال نمبر",
  imei: "IMEI", color: "رنگ", condition: "حالت ظاهری",
  accessories: "لوازم همراه", newDevice: "دستگاه جدید",
  repair: "ترمیم", orderNumber: "نمبر حواله", reportedProblem: "مشکل گزارش شده",
  diagnosis: "تشخیص", technicalNotes: "یادداشت‌های تخنیکی",
  workPerformed: "کار انجام شده", testingResult: "نتیجه تست",
  warranty: "ضمانت", expectedCompletion: "تاریخ تکمیل مورد انتظار",
  estimatedCost: "هزینه تخمینی", assignedTo: "تخنیکار مسئول",
  changeStatus: "تغییر حالت", assign: "تخصیص", addNote: "یادداشت",
  addService: "خدمت", addPart: "قطعه", deliver: "تحویل",
  receivedAt: "دریافت", timeline: "خط زمانی", parts: "قطعات مصرفی",
  stock: "موجودی", minStock: "حداقل موجودی", lowStock: "کم‌موجودی",
  movements: "حرکات", adjustment: "تعدیل", reason: "دلیل",
  sku: "SKU", unit: "واحد", purchaseCost: "قیمت خرید",
  sellingPrice: "قیمت فروش", barcode: "بارکود",
  purchase: "خرید", supplier: "تامین‌کننده", receive: "دریافت",
  draft: "پیش‌نویس", ordered: "سفارش شده",
  cancelled: "لغو شده", issued: "صادر شده",
  invoice: "فاکتور", invoiceNumber: "نمبر فاکتور", issue: "صدور",
  print: "چاپ", dueDate: "تاریخ سررسید", issueDate: "تاریخ صدور",
  lineItems: "اقلام", unitPrice: "قیمت واحد", kind: "نوع",
  addPayment: "ثبت پرداخت", paymentMethod: "روش پرداخت",
  reference: "مرجع", reverse: "برگشت", reversed: "برگشت شده",
  posted: "ثبت شده",
  expense: "مصرف", payee: "دریافت‌کننده", expenseDate: "تاریخ مصرف",
  member: "عضو", role: "نقش", permissions: "اجازه‌ها",
  inviteMember: "افزودن عضو", memberStatus: "حالت", owner: "مالک",
  temporaryPassword: "رمز عبور موقت",
  option: "گزینه", labelEn: "لیبل (انگلیسی)", labelFa: "لیبل (دری)",
  code: "کود", sortOrder: "ترتیب", parent: "والد",
  fieldKey: "کلید فیلد", label: "لیبل", fieldType: "نوع",
  required: "ضروری", options: "گزینه‌ها", entityType: "موجودیت",
  financialReport: "گزارش مالی", repairsReport: "گزارش ترمیمات",
  inventoryReport: "گزارش موجودی", customersReport: "گزارش مشتریان",
  dateFrom: "از", dateTo: "تا", revenue: "عاید",
  paymentsReceived: "پرداخت‌های دریافتی", expensesRecorded: "مصارف",
  outstandingBalances: "بیلانس‌های باقیمانده", openOrders: "حواله‌های باز",
  ordersToday: "حواله‌های امروز", topServices: "خدمات پرکاربرد",
  topParts: "قطعات پرمصرف", technicianWorkload: "بار کاری تخنیکاران",
  totalCustomers: "مشتریان", totalDevices: "دستگاه‌ها",
  totalRepairs: "حواله‌های ترمیم",
  revenueLessExpenses: "عاید منفی مصارف ثبت‌شده",
  language: "زبان", timezone: "منطقه زمانی", defaultCurrency: "واحد پول پیش‌فرض",
  numbering: "شماره‌گذاری", allowNegativeStock: "اجازه موجودی منفی",
  enforceSerial: "یکتایی سریال نمبر", enforceImei: "یکتایی IMEI",
  defaultTax: "مالیه پیش‌فرض ٪",
  received: "دریافت شد", waiting_diagnosis: "در انتظار تشخیص",
  diagnosing: "در حال تشخیص", waiting_parts: "در انتظار قطعات",
  in_progress: "در حال ترمیم", testing: "در حال تست",
  completed: "تکمیل شد", delivered: "تحویل شد",
  page: "صفحه", of: "از", next: "بعدی", previous: "قبلی",
  uploadFile: "اپلود فایل", download: "دانلود",
  viewAll: "دیدن همه", markAllRead: "همه خوانده شد",
  customerSince: "از تاریخ", invoiced: "فاکتور شده",
  byStatus: "بر اساس حالت", overview: "مرور کلی",
  placeholder: "متن راهنما",
};

const dicts: Record<Lang, typeof en> = { en, fa };

interface I18nCtx { lang: Lang; t: (k: keyof typeof en) => string; setLang: (l: Lang) => void; dir: "ltr" | "rtl"; }
const Ctx = createContext<I18nCtx>({ lang: "en", t: (k) => en[k] ?? k, setLang: () => {}, dir: "ltr" });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem("rms.lang") as Lang) || "en");
  const setLang = (l: Lang) => { setLangState(l); localStorage.setItem("rms.lang", l); };
  const dir = lang === "fa" ? "rtl" : "ltr";
  useEffect(() => { document.documentElement.dir = dir; document.documentElement.lang = lang === "fa" ? "fa" : "en"; }, [lang]);
  const t = (k: keyof typeof en) => dicts[lang][k] ?? en[k] ?? k;
  return createElement(Ctx.Provider, { value: { lang, t, setLang, dir } }, children);
}

export function useI18n() { return useContext(Ctx); }
export function useT() { return useContext(Ctx).t; }
export type TKey = keyof typeof en;
