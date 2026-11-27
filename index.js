const tableBody = document.querySelector('#itemsTable tbody')
const toast = document.querySelector('#toast')
let toastTimer
let currentUser = null
let isVoucherDirty = false
// The UI may be opened from a preview server or directly from the HTML file.
// In both cases, keep API requests pointed at the Express server.
const apiBaseUrl =
  window.location.port === '8888'
    ? ''
    : `${window.location.protocol}//${window.location.hostname || 'localhost'}:8888`
// đồng hồ
const currentClock = document.querySelector('#currentClock')
const clockTime = currentClock.querySelector('.live-clock-time')
const clockDate = currentClock.querySelector('.live-clock-date')
const vietnamTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})
const vietnamDateFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})
function updateCurrentClock() {
  const now = new Date()
  clockTime.textContent = vietnamTimeFormatter.format(now)
  clockDate.textContent = vietnamDateFormatter.format(now)
  currentClock.dateTime = now.toISOString()
}
updateCurrentClock()
window.setInterval(updateCurrentClock, 1000)

function apiUrl(path) {
  return `${apiBaseUrl}${path}`
}

function apiErrorMessage(error, fallback) {
  if (error instanceof TypeError && /fetch/i.test(error.message)) {
    return 'Không kết nối được máy chủ kho. Hãy chạy lệnh npm start trong thư mục dự án rồi thử lại.'
  }
  return error.message || fallback
}

async function readApiJson(response, action) {
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.toLowerCase().includes('application/json')) {
    const serverHint = response.status === 404
      ? 'Endpoint này chưa có trên máy chủ đang chạy. Hãy dừng máy chủ cũ, chạy npm start từ thư mục C:\\Users\\IT\\QUANLY_KHO rồi tải lại trang.'
      : 'Hãy khởi động lại máy chủ bằng npm start.'
    throw new Error(
      `Máy chủ không trả JSON cho chức năng ${action} (HTTP ${response.status}). ${serverHint}`
    )
  }
  try {
    return await response.json()
  } catch {
    throw new Error(`Máy chủ trả dữ liệu không hợp lệ khi ${action}.`)
  }
}

function notify(message, duration = 2200) {
  toast.textContent = message
  toast.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toast.classList.remove('show'), duration)
}

function rows() {
  return [...tableBody.querySelectorAll('.item-row')]
}

function parseTableNumber(value) {
  const text = String(value ?? '')
    .trim()
    .replace(/[\s\u00a0\u202f]/g, '')
  if (!text) return 0
  if (text.includes(',') && text.includes('.')) {
    return (
      Number(
        text.lastIndexOf(',') > text.lastIndexOf('.')
          ? text.replaceAll('.', '').replace(',', '.')
          : text.replaceAll(',', '')
      ) || 0
    )
  }
  if (text.includes(',')) {
// A single comma is the decimal separator used by Excel in vi-VN.
    // Repeated comma groups such as 1,234,567 are thousands separators.
    const normalized = /^[-+]?\d{1,3}(,\d{3}){2,}$/.test(text)
      ? text.replaceAll(',', '')
      : text.replace(',', '.')
    return Number(normalized) || 0
  }

    // A single period is decimal unless the value clearly uses grouped thousands.
  const normalized = /^[-+]?\d{1,3}(\.\d{3}){2,}$/.test(text)
    ? text.replaceAll('.', '')
    : text
  return Number(normalized) || 0
  
}

function recalculate() {
  let quantity = 0
  let amount = 0
  rows().forEach((row, index) => {
    row.children[1].textContent = row
      .querySelector('[contenteditable="true"]')
      ?.textContent.trim()
      ? index + 1
      : ''
    const qty = parseTableNumber(row.querySelector('.quantity')?.textContent)
    const price = parseTableNumber(row.querySelector('.price')?.textContent)
    quantity += qty
    const lineAmount = qty * price
    amount += lineAmount
    row.querySelector('.amount').textContent = lineAmount
      ? lineAmount.toLocaleString('vi-VN')
      : ''
  })
  document.querySelector('#totalQty').textContent =
    quantity.toLocaleString('vi-VN')
  document.querySelector('#totalAmount').textContent =
    amount.toLocaleString('vi-VN')
}

function copyRow() {
  const active = document.activeElement.closest?.('.item-row') || rows().at(-1)
  const clone = active.cloneNode(true)
  clone
    .querySelectorAll('[contenteditable="true"]')
    .forEach(cell => (cell.textContent = ''))
  clone.querySelectorAll('select[data-linked-warehouse]').forEach(select => {
    select.value = ''
  })
  const warehouseCell = clone.cells[6]
  if (warehouseCell && warehouseCell.getAttribute('aria-readonly') !== 'true')
  configureLinkedWarehouseCell(warehouseCell)
  clone.querySelector('.amount').textContent = ''
  tableBody.append(clone)
  clone.querySelector('[contenteditable="true"]')?.focus()
  recalculate()
}

function deleteCurrentRow() {
  const row = document.activeElement.closest?.('.item-row')
  if (row && rows().length > 1) row.remove()
  recalculate()
}

function normalizeExcelHeader(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

const excelColumnAliases = {
  itemCode: [
    'masp',
    'masanpham',
    'mahang',
    'mahanghoa',
    'mahangsp',
    'mavattu',
    'mavt',
    'mahangton',
    'itemcode',
    'productcode',
    'materialcode',
  ],
  itemName: [
    'tenhang',
    'tenhanghoa',
    'tensanpham',
    'tenvattu',
    'itemname',
    'productname',
  ],
  ecusItemCode: ['mahangecus', 'maecus', 'ecus', 'ecusitemcode', 'ecuscode'],
  warehouseCode: ['kho', 'makho', 'warehouse', 'warehousecode'],
  debitAccount: ['tkno', 'taikhoanno', 'debitaccount'],
  creditAccount: ['tkco', 'taikhoanco', 'creditaccount'],
  unit: ['donvitinh', 'dvt', 'unit'],
  color: ['mau', 'mausac', 'color', 'colour'],
  quantity: ['soluong', 'sl', 'quantity', 'qty'],
  unitPrice: ['dongia', 'unitprice', 'price'],
  amount: ['thanhtien', 'thanhtienhang', 'amount', 'total'],
}

function findExcelColumn(header, field, aliases) {
  const exactIndex = header.findIndex(value => aliases.includes(value))
  if (exactIndex >= 0) return exactIndex
  return header.findIndex(value => {
    if (field === 'itemCode' && value.includes('ecus')) return false
    return aliases.some(alias => alias.length >= 4 && value.includes(alias))
  })
}

function importExcelRows(matrix) {
  const nonEmptyRows = matrix
    .map(row => (Array.isArray(row) ? row : []))
    .filter(row => row.some(value => String(value ?? '').trim() !== ''))
  if (!nonEmptyRows.length) throw new Error('File Excel không có dữ liệu.')

  let headerEndIndex = -1
  let columnIndexes = {}
  let bestHeaderScore = 1
  for (
    let rowIndex = 0;
    rowIndex < Math.min(nonEmptyRows.length, 20);
    rowIndex++
  ) {
    for (let rowSpan = 1; rowSpan <= 3; rowSpan++) {
      const headerRows = nonEmptyRows.slice(rowIndex, rowIndex + rowSpan)
      if (!headerRows.length) continue
      const width = Math.max(...headerRows.map(row => row.length))
      const normalized = Array.from({ length: width }, (_, columnIndex) =>
        normalizeExcelHeader(
          headerRows
            .map(row => row[columnIndex] ?? '')
            .filter(Boolean)
            .join(' ')
        )
      )
      const found = Object.fromEntries(
        Object.entries(excelColumnAliases).map(([field, aliases]) => [
          field,
          findExcelColumn(normalized, field, aliases),
        ])
      )
      const score = Object.values(found).filter(index => index >= 0).length
      if (found.itemCode >= 0 && score > bestHeaderScore) {
        bestHeaderScore = score
        headerEndIndex = rowIndex + rowSpan - 1
        columnIndexes = found
      }
    }
  }

  let imported
  if (headerEndIndex >= 0) {
    imported = nonEmptyRows
      .slice(headerEndIndex + 1)
      .map(source => {
        const get = field => {
          const index = columnIndexes[field]
          return index >= 0 ? String(source[index] ?? '').trim() : ''
        }
        return {
          itemCode: get('itemCode'),
          itemName: get('itemName'),
          ecusItemCode: get('ecusItemCode'),
          warehouseCode: get('warehouseCode'),
          debitAccount: get('debitAccount'),
          creditAccount: get('creditAccount'),
          unit: get('unit'),
          color: get('color'),
          quantity: get('quantity'),
          unitPrice: get('unitPrice'),
        }
      })
      .filter(item => Object.values(item).some(value => value !== ''))
  } else {
    // Support headerless exports in the same order as the voucher grid,
    // optionally preceded by the STT column.
    const firstDataRow = nonEmptyRows.find(row =>
      row.some(value => String(value).trim())
    )
    const hasSerialNumber =
      firstDataRow?.length >= 11 && /^\d+$/.test(String(firstDataRow[0]).trim())
    const start = hasSerialNumber ? 1 : 0
    if (!firstDataRow || firstDataRow.length - start < 9)
      throw new Error(
        'Không nhận diện được cột Mã SP. File cần có tiêu đề hoặc theo thứ tự cột của danh sách hàng.'
      )
    imported = nonEmptyRows
      .map(source => {
        const hasColorColumn = source.length - start >= 10
        const isIssue = documentType() === 'out'
        return {
          itemCode: String(source[start] ?? '').trim(),
          itemName: String(source[start + 1] ?? '').trim(),
          color: hasColorColumn ? String(source[start + 2] ?? '').trim() : '',
          ecusItemCode: String(source[start + (hasColorColumn ? 3 : 2)] ?? '').trim(),
          warehouseCode: String(source[start + (hasColorColumn ? 4 : 3)] ?? '').trim(),
          debitAccount: String(source[start + (hasColorColumn ? (isIssue ? 6 : 5) : (isIssue ? 5 : 4))] ?? '').trim(),
          creditAccount: String(source[start + (hasColorColumn ? (isIssue ? 7 : 6) : (isIssue ? 6 : 5))] ?? '').trim(),
          unit: String(source[start + (hasColorColumn ? (isIssue ? 5 : 7) : (isIssue ? 4 : 6))] ?? '').trim(),
          quantity: String(source[start + (hasColorColumn ? 8 : 7)] ?? '').trim(),
          unitPrice: String(source[start + (hasColorColumn ? 9 : 8)] ?? '').trim(),
        }
      })
      .filter(item => Object.values(item).some(value => value !== ''))
  }

  if (!imported.length)
    throw new Error('Không tìm thấy dòng hàng dưới tiêu đề cột.')
  if (imported.some(item => !item.itemCode))
    throw new Error(
      'Có dòng hàng thiếu Mã SP/Mã hàng; chưa nạp dữ liệu để tránh lệch cột.'
    )

  const template = tableBody.querySelector('.item-row')
  const warehouseColumn = 6
  const rowHasItemData = row => [2, 3, 4, 5, 10, 11].some(index =>
    row.cells[index]?.textContent.trim()
  )
  const hasExistingItems = rows().some(row =>
    rowHasItemData(row)
  )
  if (!hasExistingItems) tableBody.replaceChildren()
  else rows().filter(row => !rowHasItemData(row)).forEach(row => row.remove())
  for (const item of imported) {
    const row = template.cloneNode(true)
    const isIssue = documentType() === 'out'
    const warehouseColumn = 6
    const values = isIssue
      ? [
          '',
          '',
          item.itemCode,
          item.itemName,
          item.color,
          item.ecusItemCode,
          item.warehouseCode,
          item.unit,
          item.debitAccount,
          item.creditAccount,
          item.quantity,
          item.unitPrice,
          '',
        ]
      : [
          '',
          '',
          item.itemCode,
          item.itemName,
          item.color,
          item.ecusItemCode,
          item.warehouseCode,
          item.debitAccount,
          item.creditAccount,
          item.unit,
          item.quantity,
          item.unitPrice,
          '',
        ]
    values.forEach((value, index) => {
      if (row.cells[index])
        if (index === warehouseColumn) {
          // configureLinkedWarehouseCell(
          //   row.cells[index],
          //   currentUser?.role === 'warehouse'
          //     ? currentUser.warehouseCode
          //     : value
          // )
                    // Keep the warehouse code from each imported row. The user-level
          // permissions are enforced by the server when the voucher is saved.
          configureLinkedWarehouseCell(row.cells[index], value)
        } else {
          row.cells[index].textContent = value
        }
    })
    tableBody.append(row)
  }
  recalculate()
  return imported.length
}

document.querySelector('#importExcel').addEventListener('click', () => {
  document.querySelector('#excelFileInput').click()
})

document
  .querySelector('#excelFileInput')
  .addEventListener('change', async event => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      if (!window.XLSX)
        throw new Error('Không tải được bộ đọc Excel. Hãy tải lại trang.')
      const bytes = await file.arrayBuffer()
      const workbook = XLSX.read(bytes, { type: 'array', cellDates: false })
      if (!workbook.SheetNames.length)
        throw new Error('File không có trang tính.')
      let count = 0
      let lastSheetError
      for (const sheetName of workbook.SheetNames) {
        const matrix = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
          header: 1,
          defval: '',
          raw: true,
          blankrows: false,
        })
        try {
          count = importExcelRows(matrix)
          break
        } catch (error) {
          lastSheetError = error
        }
      }
      if (!count)
        throw lastSheetError || new Error('Không tìm thấy dữ liệu hàng.')
      notify(`Đã nạp ${count} dòng hàng từ ${file.name}.`)
    } catch (error) {
      notify(error.message || 'Không đọc được dữ liệu từ file Excel.')
    } finally {
      event.target.value = ''
    }
  })

document.querySelectorAll('.tab').forEach(tab =>
  tab.addEventListener('click', () => {
    const other = tab.dataset.tab === 'other'
    document
      .querySelectorAll('.tab')
      .forEach(item => item.classList.toggle('active', item === tab))
    document.querySelector('.main-grid').classList.toggle('hidden', other)
    document.querySelector('#otherPage').classList.toggle('hidden', !other)
  })
)

const goodsTypeOptions = [
  'Nguyên liệu',
  'Phụ liệu',
  'Thành phẩm',
  'Hàng mẫu',
  'Công cụ dụng cụ',
]

const pagePresets = {
  in: {
    title: 'Phiếu nhập kho kế toán (Gia công)',
    receiver: 'Khách hàng:',
    code: '',
    voucherAction: '⟳ Tạo phiếu nhập kho gộp...',
    voucherType: ['Thành phẩm sản xuất', 'Nhập mua hàng', 'Nhập khác'],
    goodsType: goodsTypeOptions,
    headers: [
      '▧',
      'STT',
      'Mã SP',
      'Tên hàng',
      'Màu',
      'Mã hàng ECUS',
      'Kho',
      'TK Nợ',
      'TK Có',
      'Đơn vị tính',
      'Số lượng',
      'Đơn giá',
      'Thành tiền',
    ],
  },
  out: {
    title: 'Phiếu xuất kho kế toán (Gia công)',
    receiver: 'Kho xuất/khách hàng:',
    code: '',
    voucherAction: '⟳ Tạo phiếu xuất kho gộp...',
    voucherType: ['Sản xuất', { label: 'Xuất trả NCC', value: 'Xuất bán' }, 'Xuất khác'],
    goodsType: goodsTypeOptions,
    headers: [
      '▧',
      'STT',
      'Mã SP',
      'Tên hàng',
      'Màu',
      'Mã hàng ECUS',
      'Kho',
      'Đơn vị tính',
      'TK Nợ',
      'TK Có',
      'Số lượng',
      'Đơn giá',
      'Thành tiền',
    ],
  },
}

function setOptions(select, labels, selected) {
  select.replaceChildren(...labels.map(option =>
    typeof option === 'string'
      ? new Option(option, option)
      : new Option(option.label, option.value)
  ))
  select.value = selected
}

const currencySelect = document.querySelector('#currencyCode')
const exchangeRateInput = document.querySelector('.document-box .rate')
const currencyRatesDialog = document.querySelector('#currencyRatesDialog')
const exchangeRates = { VND: '1' }
try {
  Object.assign(
    exchangeRates,
    JSON.parse(localStorage.getItem('quanlykho-exchange-rates') || '{}')
  )
} catch {
  /* Start with the VND default if stored settings are unavailable. */
}

function saveExchangeRates() {
  try {
    localStorage.setItem(
      'quanlykho-exchange-rates',
      JSON.stringify(exchangeRates)
    )
  } catch {
    notify('Không thể lưu tỷ giá trên trình duyệt này.')
  }
}

function loadSelectedCurrencyRate() {
  const currency = currencySelect.value
  exchangeRateInput.value = exchangeRates[currency] ?? ''
  exchangeRateInput.readOnly = currency === 'VND'
}

function populateExchangeRateTable() {
  document.querySelectorAll('[data-currency-rate]').forEach(input => {
    input.value = exchangeRates[input.dataset.currencyRate] || ''
  })
}

currencySelect.addEventListener('change', loadSelectedCurrencyRate)
exchangeRateInput.addEventListener('input', () => {
  exchangeRates[currencySelect.value] = exchangeRateInput.value
  const tableInput = document.querySelector(
    `[data-currency-rate="${currencySelect.value}"]`
  )
  if (tableInput) tableInput.value = exchangeRateInput.value
  saveExchangeRates()
})
document.querySelector('#openCurrencyRates').addEventListener('click', () => {
  populateExchangeRateTable()
  currencyRatesDialog.showModal()
})
document
  .querySelector('#closeCurrencyRates')
  .addEventListener('click', () => currencyRatesDialog.close())
document
  .querySelector('#cancelCurrencyRates')
  .addEventListener('click', () => currencyRatesDialog.close())
document.querySelector('#saveCurrencyRates').addEventListener('click', () => {
  document.querySelectorAll('[data-currency-rate]').forEach(input => {
    const value = input.value.trim()
    if (value && Number(value) > 0)
      exchangeRates[input.dataset.currencyRate] = value
    else delete exchangeRates[input.dataset.currencyRate]
  })
  exchangeRates.VND = '1'
  saveExchangeRates()
  loadSelectedCurrencyRate()
  currencyRatesDialog.close()
  notify('Đã lưu bảng tỷ giá.')
})
loadSelectedCurrencyRate()

function changePage(page) {
  const reportMode = page === 'report'
  document
    .querySelector('.site-copyright')
    ?.classList.toggle('report-mode', reportMode)
  const previousType = document.querySelector('.page').dataset.documentType
  document
    .querySelector('#stockReportPage')
    .classList.toggle('hidden', !reportMode)
  document.querySelector('.page').classList.toggle('hidden', reportMode)
  document.querySelector('.tabs').classList.toggle('hidden', reportMode)
  document.querySelector('.actions').classList.toggle('hidden', reportMode)
  document
    .querySelectorAll('.page-choice[data-page]')
    .forEach(button =>
      button.classList.toggle('active', button.dataset.page === page)
    )
  if (reportMode) {
    document.querySelector('.titlebar strong').textContent =
      'Báo cáo nhập xuất tồn (Gia công)'
    applyWarehouseRestrictions()
    return
  }
  const config = pagePresets[page]
  if (previousType && previousType !== page) {
    // Both types keep color in column 4 and warehouse in column 6;
    // unit and account columns change order between receipt and issue.
    const columnOrder =
      page === 'out' ? [6, 9, 7, 8] : [6, 8, 9, 7]
    rows().forEach(row => {
      const endMarker = row.cells[10]
      const reorderedCells = columnOrder.map(index => row.cells[index])
      reorderedCells.forEach(cell => row.insertBefore(cell, endMarker))
    })
  }
  if (previousType && previousType !== page) currentSavedId = null
  document.querySelector('.titlebar strong').textContent = config.title
  document.querySelector('.general-box .form-row span').innerHTML =
    `${config.receiver} <b>*</b>`
  const senderPlaceholder =
    page === 'out' ? 'Chọn người nhận hàng' : 'Chọn khách hàng'
  document.querySelector('#senderName').placeholder = senderPlaceholder
  document.querySelector('#senderName').setAttribute(
    'aria-label',
    page === 'out' ? 'Người nhận hàng' : 'Khách hàng'
  )
  const senderPicker = document.querySelector('#senderPicker')
  senderPicker.setAttribute('aria-label', senderPlaceholder)
  senderPicker.querySelector('option[value=""]').textContent =
    senderPlaceholder
  const voucherInput = document.querySelector('.voucher')
  if (!currentSavedId) {
    voucherInput.value = ''
    voucherInput.placeholder = 'Đang lấy số chứng từ...'
  }
  document.querySelector('#createVoucher').textContent = config.voucherAction
  setOptions(
    document.querySelector('#voucherType'),
    config.voucherType,
    page === 'out' ? 'Sản xuất' : 'Thành phẩm sản xuất'
  )
  setOptions(
    document.querySelector('#goodsType'),
    config.goodsType,
    page === 'out' ? 'Thành phẩm' : 'Nguyên liệu'
  )
  document.querySelectorAll('#itemsTable thead th').forEach((header, index) => {
    header.textContent = config.headers[index]
  })
  document.querySelector('.page').dataset.documentType = page
  applyWarehouseRestrictions()
  if (!currentSavedId && currentUser) refreshNextVoucherNumber(page)
}

document
  .querySelectorAll('.page-choice[data-page]')
  .forEach(button =>
    button.addEventListener('click', () => changePage(button.dataset.page))
  )

let warehouseSites = []
const warehouseNames = Object.fromEntries([
  ['KHO TONG CONG TY', 'KHO TONG CONG TY'],
  ...['HUNG', 'THINH', 'PHU', 'PHAT', 'VESTON'].map(name => [
    `KHO AN ${name}`,
    `KHO XI NGHIEP AN ${name}`,
  ]),
])

function linkedStoresFor(siteCode) {
  const stores = warehouseSites.find(
    site =>
      site.siteCode.toLocaleUpperCase('vi') ===
      String(siteCode || '').toLocaleUpperCase('vi')
  )?.linkedStores || []
  if (currentUser?.role !== 'warehouse') return stores
  const allowed = new Set(currentUserWarehouseCodes().map(code => code.toLocaleUpperCase('vi')))
  return stores.filter(code => allowed.has(code.toLocaleUpperCase('vi')))
}

function currentUserWarehouseCodes() {
  if (Array.isArray(currentUser?.warehouseCodes) && currentUser.warehouseCodes.length)
    return currentUser.warehouseCodes
  if (currentUser?.role === 'warehouse') {
    const site = warehouseSites.find(
      item => item.siteCode.toLocaleUpperCase('vi') === String(currentUser.warehouseCode || '').toLocaleUpperCase('vi')
    )
    return site?.linkedStores?.length ? site.linkedStores : [currentUser.warehouseCode].filter(Boolean)
  }
  return []
}

function userPermittedSites() {
  const allowed = new Set(currentUserWarehouseCodes().map(code => code.toLocaleUpperCase('vi')))
  return warehouseSites.filter(site => {
    const siteCode = site.siteCode.toLocaleUpperCase('vi')
    return allowed.has(siteCode) || (site.linkedStores || []).some(code => allowed.has(code.toLocaleUpperCase('vi')))
  })
}

function configureLinkedWarehouseCell(cell, selectedValue = '') {
  const siteCode = document.querySelector('#warehousePicker').value
  const stores = linkedStoresFor(siteCode)
  const display = document.createElement('span')
  display.className = 'linked-warehouse-label'
  display.textContent = selectedValue || 'Chọn kho'
  const select = document.createElement('select')
  select.dataset.linkedWarehouse = 'true'
  select.classList.add('linked-warehouse-select')
  select.setAttribute('aria-label', 'Chọn kho liên kết')
  select.append(new Option('Chọn kho', ''))
  stores.forEach(store => select.append(new Option(store, store)))
  if (
    selectedValue &&
    !stores.includes(selectedValue) 
  )
    select.append(new Option(selectedValue, selectedValue))
  select.value = selectedValue
  select.addEventListener('change', () => {
    display.textContent = select.value || 'Chọn kho'
  })
  cell.replaceChildren(display, select)
}

function refreshLinkedWarehouseCells(resetInvalid = false) {
  const stores = linkedStoresFor(
    document.querySelector('#warehousePicker').value
  )
  const warehouseColumn = 6
  rows().forEach(row => {
    const cell = row.cells[warehouseColumn]
    if (!cell || cell.getAttribute('aria-readonly') === 'true') return
    const previousValue =
      cell.querySelector('select')?.value || cell.textContent.trim()
    configureLinkedWarehouseCell(
      cell,
      resetInvalid && !stores.includes(previousValue) ? '' : previousValue
    )
  })
}

async function loadWarehouseSites() {
  try {
    const response = await fetch(apiUrl('/api/warehouse-sites'))
    const result = await readApiJson(response, 'tải danh mục kho')
    if (!response.ok || !result.success)
      throw new Error(result.error || 'Không thể tải danh mục kho.')
    warehouseSites = result.data
    const picker = document.querySelector('#warehousePicker')
    const selected = picker.value
    picker.replaceChildren(new Option('Chọn kho', ''))
    warehouseSites.forEach(site =>
      picker.append(new Option(site.siteCode, site.siteCode))
    )
    picker.value = selected
    refreshLinkedWarehouseCells()
    applyWarehouseRestrictions()
    return true
  } catch (error) {
    notify(apiErrorMessage(error, 'Không thể tải danh mục kho.'))
    return false
  }
}

document.querySelector('#warehousePicker').addEventListener('change', event => {
  const code = event.target.value
  document.querySelector('#warehouseName').value =
    warehouseNames[code] || (code ? code : '')
  refreshLinkedWarehouseCells(true)
})
tableBody.addEventListener('change', event => {
  const select = event.target.closest('select[data-linked-warehouse]')
  if (!select) return
  isVoucherDirty = true
})
loadWarehouseSites()
const senderPicker = document.querySelector('#senderPicker')
const senderNameInput = document.querySelector('#senderName')
const senderAddressInput = document.querySelector('#senderAddress')
const deliveryPersonDialog = document.querySelector('#deliveryPersonDialog')
const deliveryPersonForm = document.querySelector('#deliveryPersonForm')
const deliveryPersonMessage = document.querySelector('#deliveryPersonMessage')
let deliveryPeople = []

async function loadDeliveryPeople() {
  try {
    const response = await fetch(apiUrl('/api/delivery-people'))
    const result = await response.json()
    if (!response.ok || !result.success)
      throw new Error(result.error || 'Không tải được danh sách nhà cung cấp.')
    deliveryPeople = result.data
    senderPicker.replaceChildren(
      new Option(
        documentType() === 'out' ? 'Chọn người nhận hàng' : 'Chọn khách hàng',
        ''
      ),
      ...deliveryPeople.map(
        person => new Option(person.name, String(person.id))
      )
    )
  } catch (error) {
    notify(apiErrorMessage(error, 'Không thể tải danh sách nhà cung cấp.'))
  }
}

senderPicker.addEventListener('change', event => {
  const person = deliveryPeople.find(
    item => item.id === Number(event.target.value)
  )
  senderNameInput.value = person?.name || ''
  senderAddressInput.value = person?.address || ''
})

const deliveryPersonNameInput = document.querySelector('#deliveryPersonName')
const deliveryPersonAddressInput = document.querySelector(
  '#deliveryPersonAddress'
)
const saveDeliveryPersonButton = document.querySelector('#saveDeliveryPerson')

document
  .querySelector('#openDeliveryPersonDialog')
  .addEventListener('click', () => {
    deliveryPersonNameInput.value = ''
    deliveryPersonAddressInput.value = ''
    deliveryPersonMessage.hidden = true
    deliveryPersonMessage.textContent = ''
    deliveryPersonDialog.showModal()
    deliveryPersonNameInput.focus()
  })
document
  .querySelector('#closeDeliveryPersonDialog')
  .addEventListener('click', () => deliveryPersonDialog.close())
document
  .querySelector('#cancelDeliveryPersonDialog')
  .addEventListener('click', () => deliveryPersonDialog.close())

async function saveDeliveryPerson() {
  const name = deliveryPersonNameInput.value.trim()
  const address = deliveryPersonAddressInput.value.trim()
  if (!name) {
    deliveryPersonMessage.textContent = 'Vui lòng nhập tên nhà cung cấp.'
    deliveryPersonMessage.hidden = false
    deliveryPersonNameInput.focus()
    return
  }
  if (!address) {
    deliveryPersonMessage.textContent = 'Vui lòng nhập địa chỉ nhà cung cấp.'
    deliveryPersonMessage.hidden = false
    deliveryPersonAddressInput.focus()
    return
  }

  deliveryPersonMessage.hidden = true
  saveDeliveryPersonButton.disabled = true
  saveDeliveryPersonButton.textContent = 'Đang lưu...'
  try {
    const response = await fetch(apiUrl('/api/delivery-people'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, address }),
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || !result.success) {
      const detail = result.error || `Máy chủ trả về HTTP ${response.status}.`
      throw new Error(`Không thể lưu nhà cung cấp: ${detail}`)
    }
    await loadDeliveryPeople()
    senderPicker.value = String(result.data.id)
    senderPicker.dispatchEvent(new Event('change'))
    deliveryPersonDialog.close()
    notify('Đã lưu nhà cung cấp.')
  } catch (error) {
    deliveryPersonMessage.textContent = apiErrorMessage(
      error,
      'Không thể lưu nhà cung cấp.'
    )
    deliveryPersonMessage.hidden = false
  } finally {
    saveDeliveryPersonButton.disabled = false
    saveDeliveryPersonButton.textContent = 'Lưu'
  }
}

saveDeliveryPersonButton.addEventListener('click', saveDeliveryPerson)
deliveryPersonForm.addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    event.preventDefault()
    saveDeliveryPerson()
  }
})

function activeReportTable() {
  return (
    document.querySelector(
      '#reportResults.detail-view .paper-table-wrap:not(.inventory-table) table'
    ) || document.querySelector('.inventory-table .inventory-ledger')
  )
}

function reportNumber(value) {
  const number = Number(value) || 0
  return number.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
}

function reportDate(value) {
  if (!value) return ''
  const [year, month, day] = String(value).slice(0, 10).split('-')
  return year && month && day ? `${day}/${month}/${year}` : String(value)
}

function balanceText(value) {
  return value < 0 ? `(${reportNumber(Math.abs(value))})` : reportNumber(value)
}

function wrapReportText(text, maxCharacters = 20) {
  const lines = []
  let line = ''
  for (const sourceWord of String(text).trim().split(/\s+/)) {
    let word = sourceWord
    const wordCharacters = Array.from(word)
    while (wordCharacters.length > maxCharacters) {
      if (line) {
        lines.push(line)
        line = ''
      }
      lines.push(wordCharacters.splice(0, maxCharacters).join(''))
    }
    word = wordCharacters.join('')
    if (!word) continue
    if (line && Array.from(`${line} ${word}`).length > maxCharacters) {
      lines.push(line)
      line = word
    } else {
      line = line ? `${line} ${word}` : word
    }
  }
  if (line) lines.push(line)
  return lines.join('\n')
}

function addReportRow(tbody, values, className = '') {
  const table = tbody.closest('table')
  const row = document.createElement('tr')
  if (className) row.className = className
  values.forEach((entry, index) => {
    const cell = document.createElement('td')
    if (entry && typeof entry === 'object') {
      cell.colSpan = entry.colSpan || 1
      cell.textContent = String(entry.value ?? '')
    } else {
      cell.textContent = String(entry ?? '')
    }
    if (
      index === 4 &&
      !table?.classList.contains('inventory-ledger') &&
      !(entry && typeof entry === 'object') &&
      Array.from(cell.textContent).length > 20
    ) {
      cell.textContent = wrapReportText(cell.textContent)
      cell.classList.add('wrapped-report-description')
    }
    if (cell.textContent.length > 10) cell.classList.add('long-report-cell')
    row.append(cell)
  })
  tbody.append(row)
}

let inventoryReportPage = 1
let inventoryReportPageSize = 10

function updateInventoryReportPagination() {
  const table = activeReportTable()
  const rows = [...(table?.tBodies[0]?.rows || [])]
  const query = document
    .querySelector('#inventorySearch')
    .value.trim().toLocaleLowerCase('vi')
  const itemRows = new Map()
  for (const row of rows) {
    const itemIndex = row.dataset.reportProductIndex
    if (itemIndex === undefined) continue
    if (!itemRows.has(itemIndex)) itemRows.set(itemIndex, [])
    itemRows.get(itemIndex).push(row)
  }

  const visibleItems = [...itemRows.entries()]
    .filter(([, groupedRows]) =>
      !query || groupedRows.some(row => row.textContent.toLocaleLowerCase('vi').includes(query))
    )
    .map(([itemIndex]) => itemIndex)
  const pageCount = Math.max(1, Math.ceil(visibleItems.length / inventoryReportPageSize))
  inventoryReportPage = Math.min(inventoryReportPage, pageCount)
  const pageStart = (inventoryReportPage - 1) * inventoryReportPageSize
  const pageItems = new Set(visibleItems.slice(pageStart, pageStart + inventoryReportPageSize))
  for (const [itemIndex, groupedRows] of itemRows) {
    for (const row of groupedRows) row.hidden = !pageItems.has(itemIndex)
  }

  const firstItem = visibleItems.length ? pageStart + 1 : 0
  const lastItem = Math.min(pageStart + inventoryReportPageSize, visibleItems.length)
  document.querySelector('#inventoryReportCount').textContent =
    `Hiển thị ${firstItem}-${lastItem} / ${visibleItems.length} mặt hàng`

  const buttonContainer = document.querySelector('#inventoryReportPageButtons')
  buttonContainer.replaceChildren()
  const makeButton = (label, page, { disabled = false, active = false, ariaLabel = '' } = {}) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = label
    button.disabled = disabled
    button.classList.toggle('is-active', active)
    if (ariaLabel) button.setAttribute('aria-label', ariaLabel)
    button.addEventListener('click', () => {
      inventoryReportPage = page
      updateInventoryReportPagination()
    })
    buttonContainer.append(button)
  }
  makeButton('‹ Trước', Math.max(1, inventoryReportPage - 1), {
    disabled: inventoryReportPage <= 1 || visibleItems.length === 0,
    ariaLabel: 'Trang trước',
  })
  const windowStart = Math.max(1, Math.min(inventoryReportPage - 2, pageCount - 4))
  const windowEnd = Math.min(pageCount, windowStart + 4)
  for (let page = windowStart; page <= windowEnd; page += 1) {
    makeButton(String(page), page, { active: page === inventoryReportPage })
  }
  makeButton('Sau ›', Math.min(pageCount, inventoryReportPage + 1), {
    disabled: inventoryReportPage >= pageCount || visibleItems.length === 0,
    ariaLabel: 'Trang sau',
  })
}

document.querySelector('#inventoryReportPageSize').addEventListener('change', event => {
  inventoryReportPageSize = Number(event.target.value) || 10
  inventoryReportPage = 1
  updateInventoryReportPagination()
})

function renderInventoryReport(movements, fromDate, contractFilter, detailView) {
  document.querySelector('#reportResults').classList.toggle('detail-view', detailView)
  const products = new Map()
  for (const movement of movements) {
    const itemCode = String(movement.itemCode || '').trim()
    if (!itemCode) continue
    const warehouseCode = String(movement.warehouseCode || '').trim()
    const color = String(movement.color || '').trim()
    const productKey = `${warehouseCode.toLocaleUpperCase('vi')}\u0000${itemCode.toLocaleUpperCase('vi')}\u0000${color.toLocaleUpperCase('vi')}`
    if (!products.has(productKey)) {
      products.set(productKey, {
        warehouseCode,
        itemCode,
        itemName: movement.itemName || '',
        customsDeclarationNos: new Set(),
        color,
        unit: movement.unit || '',
        openingQty: 0,
        openingAmount: 0,
        hasOpeningBalance: false,
        receiptQty: 0,
        receiptAmount: 0,
        issueQty: 0,
        issueAmount: 0,
        periodMovements: [],
      })
    }
    const product = products.get(productKey)
    if (!product.itemName && movement.itemName) product.itemName = movement.itemName
    if (movement.customsDeclarationNo) {
      product.customsDeclarationNos.add(String(movement.customsDeclarationNo).trim())
    }
    if (!product.color && color) product.color = color
    if (!product.unit && movement.unit) product.unit = movement.unit
    const quantity = Number(movement.quantity) || 0
    const amount = Number(movement.amount) || 0
    const isOpening = fromDate && movement.movementDate < fromDate
    if (isOpening) {
      const direction = movement.movementType === 'in' ? 1 : -1
      product.openingQty += direction * quantity
      product.openingAmount += direction * amount
    } else {
      product.periodMovements.push(movement)
      if (movement.movementType === 'in') {
        product.receiptQty += quantity
        product.receiptAmount += amount
      } else {
        product.issueQty += quantity
        product.issueAmount += amount
      }
    }
  }

  for (const product of products.values()) {
    product.hasOpeningBalance = product.openingQty !== 0
  }

  const hasDateFilter = Boolean(fromDate || toDate)
  const productRows = [...products.values()]
    // Earlier movements are included by the API to calculate opening balances.
    // Hide products that have no movement inside the selected period.
    .filter(product => !hasDateFilter || product.periodMovements.length > 0)
    .sort((left, right) =>
      left.warehouseCode.localeCompare(right.warehouseCode, 'vi', { numeric: true }) ||
      left.itemCode.localeCompare(right.itemCode, 'vi', { numeric: true }) ||
      left.color.localeCompare(right.color, 'vi', { numeric: true })
    )
  const summaryBody = document.querySelector(
    '#reportResults .inventory-table .inventory-ledger tbody'
  )
  const detailBody = document.querySelector(
    '#reportResults .paper-table-wrap:not(.inventory-table) .stock-ledger tbody'
  )
  summaryBody.replaceChildren()
  detailBody.replaceChildren()

  if (!productRows.length) {
    addReportRow(summaryBody, [{ value: 'Không có dữ liệu phù hợp với điều kiện lọc.', colSpan: 19 }])
    addReportRow(detailBody, [{ value: 'Không có dữ liệu phù hợp với điều kiện lọc.', colSpan: 10 }])
    inventoryReportPage = 1
    updateInventoryReportPagination()
    return
  }

  const totals = {
    openingQty: 0,
    openingAmount: 0,
    hasOpeningBalance: false,
    receiptQty: 0,
    receiptAmount: 0,
    issueQty: 0,
    issueAmount: 0,
    endingQty: 0,
    endingAmount: 0,
  }
  let lineNumber = 1
  addReportRow(
    detailBody,
    [
      // {
      //   value: `Số hợp đồng: ${contractFilter || 'Tất cả hợp đồng'}`,
      //   colSpan: 10,
      // },
    ],
    'contract-row'
  )

  productRows.forEach((product, index) => {
    const summaryStart = summaryBody.rows.length
    const detailStart = detailBody.rows.length
    const endingQty = product.openingQty + product.receiptQty - product.issueQty
    const endingAmount =
      product.openingAmount + product.receiptAmount - product.issueAmount
    totals.openingQty += product.openingQty
    totals.openingAmount += product.openingAmount
    totals.hasOpeningBalance ||= product.hasOpeningBalance
    totals.receiptQty += product.receiptQty
    totals.receiptAmount += product.receiptAmount
    totals.issueQty += product.issueQty
    totals.issueAmount += product.issueAmount
    totals.endingQty += endingQty
    totals.endingAmount += endingAmount

    const customsDeclarationText = [...product.customsDeclarationNos].join(', ') || 'Không có tờ khai'

    addReportRow(summaryBody, [
      index + 1,
      product.warehouseCode,
      product.itemCode,
      product.itemName,
      customsDeclarationText,
      product.color,
      product.unit,
      reportNumber(product.openingQty),
      product.hasOpeningBalance
        ? reportNumber(
            product.openingQty ? product.openingAmount / product.openingQty : 0
          )
        : '',
      product.hasOpeningBalance ? reportNumber(product.openingAmount) : '',
      reportNumber(product.receiptQty),
      reportNumber(
        product.receiptQty ? product.receiptAmount / product.receiptQty : 0
      ),
      reportNumber(product.receiptAmount),
      reportNumber(product.issueQty),
      reportNumber(
        product.issueQty ? product.issueAmount / product.issueQty : 0
      ),
      reportNumber(product.issueAmount),
      reportNumber(endingQty),
      reportNumber(endingQty ? endingAmount / endingQty : 0),
      reportNumber(endingAmount),
    ])

    const productCustomsDeclarationNos = [
      ...new Set(
        product.periodMovements
          .map(movement => String(movement.customsDeclarationNo || '').trim())
          .filter(Boolean)
      ),
    ]
    addReportRow(
      detailBody,
      [{
        value: `Số tờ khai: ${productCustomsDeclarationNos.length ? productCustomsDeclarationNos.join(', ') : 'Không có'}　Mã kho: ${product.warehouseCode || '(chưa có kho)'}　Mã SP: ${product.itemCode}　Tên hàng: ${product.itemName}　Màu: ${product.color || ''}`,
        colSpan: 10,
      }],
      'product-row'
    )
    addReportRow(
      detailBody,
      [
        lineNumber++,
        '',
        '',
        '',
        '(Số tồn đầu kỳ)',
        '',
        '',
        '',
        balanceText(product.openingQty),
        '',
      ],
      'opening-row'
    )
    let runningBalance = product.openingQty
    for (const movement of product.periodMovements) {
      const isReceipt = movement.movementType === 'in'
      const quantity = Number(movement.quantity) || 0
      runningBalance += isReceipt ? quantity : -quantity
      const description = [
        movement.description,
        movement.customerName && `Đối tượng: ${movement.customerName}`,
      ].filter(Boolean).join(' · ')
      addReportRow(detailBody, [
        lineNumber++,
        reportDate(movement.movementDate),
        isReceipt ? movement.voucherNo : '',
        isReceipt ? '' : movement.voucherNo,
        description,
        reportDate(movement.movementDate),
        isReceipt ? reportNumber(quantity) : '',
        isReceipt ? '' : reportNumber(quantity),
        balanceText(runningBalance),
        '',
      ])
    }
    addReportRow(
      detailBody,
      [
        { value: 'Cộng cuối kỳ', colSpan: 6 },
        reportNumber(product.receiptQty),
        reportNumber(product.issueQty),
        balanceText(endingQty),
        '',
      ],
      'subtotal-row'
    )
    for (const row of [...summaryBody.rows].slice(summaryStart)) {
      row.dataset.reportProductIndex = String(index)
    }
    for (const row of [...detailBody.rows].slice(detailStart)) {
      row.dataset.reportProductIndex = String(index)
    }
  })

  addReportRow(
    summaryBody,
    [
      { value: 'Cộng', colSpan: 7 },
      reportNumber(totals.openingQty),
      '',
      totals.hasOpeningBalance ? reportNumber(totals.openingAmount) : '',
      reportNumber(totals.receiptQty),
      '',
      reportNumber(totals.receiptAmount),
      reportNumber(totals.issueQty),
      '',
      reportNumber(totals.issueAmount),
      reportNumber(totals.endingQty),
      '',
      reportNumber(totals.endingAmount),
    ],
    'subtotal-row'
  )
  inventoryReportPage = 1
  updateInventoryReportPagination()
}

async function showInventoryReport(detail = false) {
  const form = new FormData(document.querySelector('#stockReportForm'))
  const from = form.get('fromDate')
  const to = form.get('toDate')
  if (from && to && from > to) {
    notify('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.')
    return false
  }
  const category = form.get('goodsCategory')
  const movementCategory = form.get('movementCategory') || 'all'
  const warehouse = form.get('warehouse') || ''
  const requestWarehouse = warehouse
  const contract = form.get('contract')
  const voucherType = form.get('voucherType') || ''
  const customer = form.get('customer')?.trim() || ''
  const color = form.get('color')?.trim() || ''
  const productCode = form.get('productCode')?.trim() || ''
  const query = new URLSearchParams({
    fromDate: from || '',
    toDate: to || '',
    warehouse: requestWarehouse || '',
    productCode,
    contract: contract || '',
    voucherType,
    customer,
    color,
    category: category || '',
    movementCategory,
  })
  const actionButton = document.querySelector(
    detail ? '#detailReportBtn' : '#stockReportForm button[type="submit"]'
  )
  const buttonText = actionButton.textContent
  actionButton.disabled = true
  actionButton.textContent = 'Đang tải dữ liệu...'
  try {
    const response = await fetch(apiUrl(`/api/inventory-report?${query}`))
    const result = await readApiJson(response, 'tải báo cáo nhập xuất tồn')
    if (!response.ok || !result.success)
      throw new Error(result.error || 'Không tải được dữ liệu báo cáo.')
   const movements = result.data.movements || []
    renderInventoryReport(movements, from, to, contract, detail)
  } catch (error) {
    notify(apiErrorMessage(error, 'Không tải được dữ liệu báo cáo.'))
    return false
  } finally {
    actionButton.disabled = false
    actionButton.textContent = buttonText
  }
  const displayDate = value =>
    value ? new Date(`${value}T00:00:00`).toLocaleDateString('vi-VN') : ''
  const movementCategoryLabel = {
    all: 'Tất cả danh mục',
    in: 'Phiếu nhập',
    out: 'Phiếu xuất',
  }[movementCategory] || 'Tất cả danh mục'
  const voucherTypeLabel = voucherType === 'Xuất bán' ? 'Xuất trả NCC' : voucherType
  const goodsCategoryLabel = {
    'Xuất tất cả': 'Tất cả',
    'Nguyên liệu': 'Nguyên liệu',
    'Phụ liệu': 'Phụ liệu',
    'Thành phẩm': 'Thành phẩm',
    'Công cụ dụng cụ': 'Công cụ dụng cụ',
    'Hàng mẫu': 'Hàng mẫu',
  }[category] || 'Tất cả'
  const filterSummary = [
    `Danh mục: ${movementCategoryLabel}`,
    `Loại hàng hóa: ${goodsCategoryLabel}`,
    `Loại phiếu: ${voucherTypeLabel || 'Tất cả'}`,
    `Từ ngày: ${displayDate(from) || 'Tất cả'}`,
    `Đến ngày: ${displayDate(to) || 'Tất cả'}`,
    `Mã kho: ${warehouse || 'Tất cả'}`,
    `Khách hàng: ${customer || 'Tất cả'}`,
    `Màu: ${color || 'Tất cả'}`,
    `Mã SP: ${productCode || 'Tất cả'}`,
    `Hợp đồng: ${contract || 'Tất cả'}`,
  ].join('　|　')
  document.querySelector('#paperFilterSummary').textContent =
    `Điều kiện lọc: ${filterSummary}`
  document.querySelector('#paperFrom').textContent = displayDate(from)
  document.querySelector('#paperTo').textContent = displayDate(to)
  document.querySelector('#paperWarehouseName').textContent =
    warehouse ? warehouseNames[warehouse] || warehouse : 'Tất cả kho'
  document.querySelector('#paperWarehouseCode').textContent = warehouse || 'Tất cả kho'
  document.querySelector('#paperContract').textContent = contract || 'Tất cả hợp đồng'
  document.querySelector('#paperFormCode').textContent =
    `${detail ? 'Báo cáo chi tiết' : 'Báo cáo nhập xuất tồn'} · ${movementCategoryLabel}`
  document.querySelector('.paper-title').textContent = detail
    ? 'THẺ KHO CHI TIẾT'
    : 'BÁO CÁO NHẬP XUẤT TỒN'
  document
    .querySelector('#reportResults')
    .classList.toggle('detail-view', detail)
  if (form.get('foreignCurrency'))
    notify(
      'Bản xem trước đang hiển thị trị giá minh họa; chưa quy đổi theo tỷ giá ngoại tệ.'
    )
  document.querySelector('#reportResults').classList.remove('hidden')
  document.querySelector('#stockReportPage').classList.add('is-viewing-report')
  document.querySelector('#inventorySearch').value = ''
  updateInventoryReportPagination()
  return true
}

document.querySelector('#stockReportForm').addEventListener('submit', event => {
  event.preventDefault()
  showInventoryReport(false)
})
const reportFilterForm = document.querySelector('#stockReportForm')
const reportVoucherType = reportFilterForm.querySelector('select[name="voucherType"]')
const receiptTypeValues = new Set([
  'Nhập mua hàng',
  'Nhập khác',
])
const issueTypeValues = new Set([
  'Thành phẩm sản xuất',
  'Sản xuất',
  'Xuất bán',
  'Xuất khác',
])
reportVoucherType.addEventListener('change', () => {
  const value = reportVoucherType.value
  const movementValue = receiptTypeValues.has(value)
    ? 'in'
    : issueTypeValues.has(value)
      ? 'out'
      : 'all'
  reportFilterForm.querySelector(
    `input[name="movementCategory"][value="${movementValue}"]`
  ).checked = true
})
document
  .querySelector('#detailReportBtn')
  .addEventListener('click', () => showInventoryReport(true))

document.querySelector('#closeReport').addEventListener('click', () => {
  document.querySelector('#reportResults').classList.add('hidden')
  document.querySelector('#reportResults').classList.remove('detail-view')
  document
    .querySelector('#stockReportPage')
    .classList.remove('is-viewing-report')
  changePage(document.querySelector('.page').dataset.documentType || 'in')
})

document
  .querySelector('#printInventory')
  .addEventListener('click', () => window.print())
window.addEventListener('beforeprint', () => {
  document
    .querySelectorAll('#reportResults [data-report-product-index]')
    .forEach(row => {
      row.hidden = false
    })
})
window.addEventListener('afterprint', () => updateInventoryReportPagination())
document.querySelector('#firstReportPage').disabled = true
document.querySelector('#previousReportPage').disabled = true
document.querySelector('#nextReportPage').disabled = true
document.querySelector('#lastReportPage').disabled = true
document
  .querySelector('#focusReportSearch')
  .addEventListener('click', () =>
    document.querySelector('#inventorySearch').focus()
  )
document.querySelector('#closeReportViewer').addEventListener('click', () => {
  document.querySelector('#reportResults').classList.add('hidden')
  document.querySelector('#reportResults').classList.remove('detail-view')
  document
    .querySelector('#stockReportPage')
    .classList.remove('is-viewing-report')
})
document.querySelector('#refreshInventory').addEventListener('click', () => {
  document.querySelector('#inventorySearch').value = ''
  document.querySelector('#reportZoom').value = '100'
  document.querySelector('.report-paper').style.zoom = '1'
  inventoryReportPage = 1
  updateInventoryReportPagination()
  notify('Báo cáo đã được làm mới.')
})
document.querySelector('#editReportFilters').addEventListener('click', () => {
  document
    .querySelector('#stockReportPage')
    .classList.remove('is-viewing-report')
  document.querySelector('#reportResults').classList.add('hidden')
  document
    .querySelector('#stockReportForm')
    .scrollIntoView({ behavior: 'smooth', block: 'start' })
})
document.querySelector('#inventorySearch').addEventListener('input', event => {
  inventoryReportPage = 1
  updateInventoryReportPagination()
})
document.querySelector('#reportZoom').addEventListener('change', event => {
  document.querySelector('.report-paper').style.zoom =
    `${Number(event.target.value) / 100}`
})
document.querySelector('#exportInventoryCsv').addEventListener('click', () => {
  const table = activeReportTable()
  const subheaders = [...table.tHead.rows[1].cells]
  let subheaderIndex = 0
  const headers = [...table.tHead.rows[0].cells].flatMap(cell => {
    const count = Number(cell.colSpan) || 1
    if (count === 1) return [cell.innerText.trim()]
    const parent = cell.innerText.trim()
    return Array.from(
      { length: count },
      () => `${parent} - ${subheaders[subheaderIndex++].innerText.trim()}`
    )
  })
  const numberColumns = new Set(
    headers.flatMap((header, index) =>
      /^(Tồn đầu kỳ|Nhập trong kỳ|Xuất trong kỳ|Tồn cuối kỳ) - (Số lượng|Đơn giá|Thành tiền)$/.test(header)
        ? [index]
        : []
    )
  )
  const parseReportNumber = value => {
    const text = String(value ?? '').trim()
    const isNegative = /^\(.*\)$/.test(text)
    const normalized = text.replace(/[()]/g, '').replace(/[.\s]/g, '').replace(',', '.')
    const number = Number(normalized)
    return normalized && Number.isFinite(number)
      ? isNegative ? -number : number
      : value
  }
  const data = [headers]
  const merges = []
  ;[...table.tBodies[0].rows].forEach((row, rowIndex) => {
    const values = Array(headers.length).fill('')
    let columnIndex = 0
    ;[...row.cells].forEach(cell => {
      while (columnIndex < values.length && values[columnIndex] !== '') columnIndex += 1
      const span = Math.max(1, cell.colSpan || 1)
      const value = cell.innerText.trim()
      values[columnIndex] = numberColumns.has(columnIndex)
        ? parseReportNumber(value)
        : value
      if (span > 1)
        merges.push({
          s: { r: rowIndex + 1, c: columnIndex },
          e: { r: rowIndex + 1, c: Math.min(headers.length - 1, columnIndex + span - 1) },
        })
      columnIndex += span
    })
    data.push(values)
  })
  const worksheet = XLSX.utils.aoa_to_sheet(data)
  numberColumns.forEach(columnIndex => {
    for (let rowIndex = 1; rowIndex < data.length; rowIndex += 1) {
      const address = XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex })
      const cell = worksheet[address]
      if (cell && typeof cell.v === 'number') cell.z = '#,##0.##'
    }
  })
  worksheet['!merges'] = merges
  worksheet['!cols'] = headers.map((header, index) => {
    const contentWidth = data.reduce(
      (width, row) => Math.max(width, String(row[index] ?? '').length + 2),
      0
    )
    return { wch: Math.max(12, Math.min(36, Math.max(header.length + 2, contentWidth))) }
  })
  worksheet['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: data.length - 1, c: headers.length - 1 } }) }
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Bao cao ton kho')
  XLSX.writeFile(workbook, 'bao-cao-nhap-xuat-ton.xlsx')
})

function cellValue(row, index) {
  return (
    row.cells[index]?.querySelector('select')?.value ||
    row.cells[index]?.textContent.trim() ||
    ''
  )
}

function collectReceiptItems() {
  return rows()
    .map(row => ({
      itemCode: cellValue(row, 2),
      itemName: cellValue(row, 3),
      color: cellValue(row, 4),
      ecusItemCode: cellValue(row, 5),
      warehouseCode: cellValue(row, 6),
      debitAccount: cellValue(row, 7),
      creditAccount: cellValue(row, 8),
      unit: cellValue(row, 9),
      quantity: parseTableNumber(cellValue(row, 10)),
      unitPrice: parseTableNumber(cellValue(row, 11)),
    }))
    .filter(item =>
      Object.values(item).some(value => value !== '' && value !== 0)
    )
}

function collectIssueItems() {
  return rows()
    .map(row => ({
      itemCode: cellValue(row, 2),
      itemName: cellValue(row, 3),
      color: cellValue(row, 4),
      ecusItemCode: cellValue(row, 5),
      warehouseCode: cellValue(row, 6),
      unit: cellValue(row, 7),
      debitAccount: cellValue(row, 8),
      creditAccount: cellValue(row, 9),
      quantity: parseTableNumber(cellValue(row, 10)),
      unitPrice: parseTableNumber(cellValue(row, 11)),
    }))
    .filter(item =>
      Object.values(item).some(value => value !== '' && value !== 0)
    )
}

function receiptPayload() {
  return {
    deliveryPersonId: senderPicker.value,
    transporterName: document.querySelector('#transporterName').value,
    description: document.querySelector('#receiptDescription').value,
    warehouseCode: document.querySelector('#warehousePicker').value,
    customsDeclarationNo: document.querySelector('#customsDeclarationNo').value,
    customsDeclarationDate: document.querySelector('#customsDeclarationDate')
      .value,
    contractNo: document.querySelector('#contractNo').value,
    contractDate: document.querySelector('#contractDate').value,
    invoiceNo: document.querySelector('#invoiceNo').value,
    invoiceDate: document.querySelector('#invoiceDate').value,
    voucherNo: document.querySelector('#voucherNo').value,
    voucherDate: document.querySelector('#voucherDate').value,
    originalVoucherNo: document.querySelector('#originalVoucherNo').value,
    originalVoucherDate: document.querySelector('#originalVoucherDate').value,
    exchangeRate: exchangeRateInput.value,
    currency: currencySelect.value,
    receiptType: document.querySelector('#voucherType').value,
    itemType: document.querySelector('#goodsType').value,
    isSelfSupplied: document.querySelector('#isSelfSupplied').checked,
    items:
      documentType() === 'out' ? collectIssueItems() : collectReceiptItems(),
  }
}

async function saveReceipt() {
  if (document.querySelector('.page').dataset.documentType !== 'in') {
    notify('Chức năng này hiện chỉ áp dụng cho phiếu nhập kho.')
    return
  }

  const payload = receiptPayload()
  if (!payload.voucherNo.trim() || !payload.voucherDate) {
    notify('Vui lòng nhập số và ngày chứng từ.')
    return
  }
  if (
    !payload.items.length ||
    payload.items.some(item => !item.itemCode.trim())
  ) {
    notify('Vui lòng nhập ít nhất một dòng hàng và mã hàng.')
    return
  }

  const saveButton = document.querySelector('#saveVoucher')
  saveButton.disabled = true
  saveButton.textContent = 'Đang ghi...'
  try {
    const response = await fetch(apiUrl('/api/inventory-receipts'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const result = await response.json()
    if (!response.ok || !result.success)
      throw new Error(result.error || 'Không thể lưu phiếu nhập kho.')
    currentSavedId = `in:${result.data.voucherNo}`
    isVoucherDirty = false
    document.querySelector('#receiptStatus').textContent = 'Đã ghi'
    notify(`Đã ghi phiếu ${result.data.voucherNo} vào cơ sở dữ liệu.`)
  } catch (error) {
    notify(apiErrorMessage(error, 'Không thể lưu phiếu nhập kho.'))
  } finally {
    saveButton.disabled = false
    saveButton.textContent = '▣ Ghi'
  }
}

tableBody.addEventListener('input', recalculate)
document.querySelector('.page').addEventListener('input', () => {
  isVoucherDirty = true
})
document.querySelector('.page').addEventListener('change', () => {
  isVoucherDirty = true
})
tableBody.addEventListener('focusin', event => {
  const row = event.target.closest('.item-row')
  if (row)
    rows().forEach(item => item.classList.toggle('selected', item === row))
})

document
  .querySelector('#copyVoucher')
  .addEventListener('click', () => createVoucher(true))
document
  .querySelector('#newVoucher')
  .addEventListener('click', () => createVoucher(false))
function printVoucherDate(value, monthWords = false) {
  if (!value) return ''
  const [year, month, day] = String(value).slice(0, 10).split('-')
  if (!year || !month || !day) return value
  return monthWords
    ? `Ngày ${Number(day)} tháng ${Number(month)} năm ${year}`
    : `${day}/${month}/${year}`
}

function prepareVoucherPrint() {
  const isIssue = document.querySelector('#generalPage').dataset.documentType === 'out'
  const currency = currencySelect.value || 'VND'
  const date = document.querySelector('#voucherDate').value
  const warehousePicker = document.querySelector('#warehousePicker')
  const rowsForPrint = rows().filter(row =>
    [2, 3, 4].some(index => row.cells[index]?.textContent.trim())
  )
  const accountColumn = isIssue ? { debit: 8, credit: 9 } : { debit: 7, credit: 8 }
  const distinctAccounts = column => [...new Set(rowsForPrint
    .map(row => row.cells[column]?.textContent.trim())
    .filter(Boolean))].join(', ')
  const setPrintText = (id, value) => {
    document.getElementById(id).textContent = value || ''
  }

  setPrintText('voucherPrintTitle', isIssue ? 'PHIẾU XUẤT KHO' : 'PHIẾU NHẬP KHO')
  setPrintText('voucherPrintDate', printVoucherDate(date, true))
  setPrintText('voucherPrintNumber', document.querySelector('#voucherNo').value)
  setPrintText('voucherPrintDebit', distinctAccounts(accountColumn.debit))
  setPrintText('voucherPrintCredit', distinctAccounts(accountColumn.credit))
  setPrintText('voucherPrintPartner', document.querySelector('#senderName').value)
  const printSite = warehouseSites.find(site => site.siteCode.toLocaleUpperCase('vi') === warehousePicker.value.toLocaleUpperCase('vi'))
  setPrintText('voucherPrintAddress', printSite?.address || '')
  const contractNo = document.querySelector('#contractNo').value.trim()
  const contractDate = document.querySelector('#contractDate').value
  setPrintText('voucherPrintContract', [contractNo, contractDate && printVoucherDate(contractDate)].filter(Boolean).join(' - '))
  setPrintText('voucherPrintReason', document.querySelector('#receiptDescription').value)
  document.querySelector('#voucherPrintWarehouseLabel').textContent = isIssue ? 'Xuất tại kho:' : 'Nhập tại kho:'
  setPrintText('voucherPrintWarehouse', document.querySelector('#warehouseName').value || warehousePicker.selectedOptions[0]?.textContent)
  setPrintText('voucherPrintTransporter', document.querySelector('#transporterName').value)
  const customs = [document.querySelector('#customsDeclarationNo').value, printVoucherDate(document.querySelector('#customsDeclarationDate').value)].filter(Boolean).join(' - ')
  const invoice = [document.querySelector('#invoiceNo').value, printVoucherDate(document.querySelector('#invoiceDate').value)].filter(Boolean).join(' - ')
  setPrintText('voucherPrintCustoms', customs)
  setPrintText('voucherPrintInvoice', invoice)
  document.querySelectorAll('.voucherPrintCurrency').forEach(node => { node.textContent = currency })

  const printBody = document.querySelector('#voucherPrintItems')
  printBody.replaceChildren()
  rowsForPrint.forEach((row, index) => {
    const unitIndex = isIssue ? 7 : 9
    const itemName = row.cells[3]?.textContent.trim() || ''
    const color = row.cells[4]?.textContent.trim() || ''
    const quantity = row.cells[10]?.textContent.trim() || ''
    const itemValues = [
      String(index + 1),
      [itemName, color && `Màu: ${color}`].filter(Boolean).join(' · '),
      row.cells[2]?.textContent.trim() || '',
      row.cells[unitIndex]?.textContent.trim() || '',
      quantity,
      quantity,
      row.cells[11]?.textContent.trim() || '',
      row.cells[12]?.textContent.trim() || '',
    ]
    const tr = document.createElement('tr')
    itemValues.forEach(value => {
      const td = document.createElement('td')
      td.textContent = value
      tr.append(td)
    })
    printBody.append(tr)
  })
  setPrintText('voucherPrintTotal', document.querySelector('#totalAmount').textContent)
  setPrintText('voucherPrintSignedDate', printVoucherDate(date, true))
  const amountWords = document.querySelector('#voucherPrintAmountWords')
  amountWords.textContent = ''
  amountWords.parentElement.hidden = true
}

document.querySelector('#exportVoucherExcel').addEventListener('click', async () => {
  try {
  const isIssue = document.querySelector('#generalPage').dataset.documentType === 'out'
  const currency = currencySelect.value || 'VND'
  const voucherDate = document.querySelector('#voucherDate').value
  const warehousePicker = document.querySelector('#warehousePicker')
  const warehouse = document.querySelector('#warehouseName').value.trim() ||
    (warehousePicker.value ? warehousePicker.selectedOptions[0]?.textContent.trim() : '')
  const voucherRows = rows().filter(row =>
    [2, 3, 4].some(index => row.cells[index]?.textContent.trim())
  )
  const accountColumns = isIssue ? { debit: 8, credit: 9 } : { debit: 7, credit: 8 }
  const accounts = column => [...new Set(voucherRows
    .map(row => row.cells[column]?.textContent.trim())
    .filter(Boolean))].join(', ')
  const value = id => document.getElementById(id)?.value?.trim() || ''
  const parseVoucherExportNumber = input => {
    const text = String(input ?? '').trim().replace(/[\s\u00a0\u202f]/g, '')
    if (!text) return 0
    const negative = /^\(.*\)$/.test(text)
    const unsigned = text.replace(/[()]/g, '')
    let normalized = unsigned
    if (unsigned.includes(',') && unsigned.includes('.')) {
      normalized = unsigned.lastIndexOf(',') > unsigned.lastIndexOf('.')
        ? unsigned.replaceAll('.', '').replace(',', '.')
        : unsigned.replaceAll(',', '')
    } else if (unsigned.includes(',')) {
      normalized = unsigned.replace(',', '.')
    } else if (/^[-+]?\d{1,3}(\.\d{3})+$/.test(unsigned)) {
      normalized = unsigned.replaceAll('.', '')
    }
    const number = Number(normalized)
    if (!Number.isFinite(number)) return 0
    return negative ? -number : number
  }
  const escapeHtml = text => String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
  const cell = (text, options = {}) => {
   const { tag = 'td', colSpan = 1, rowSpan = 1, className = '', style = '' } = options
    const content = escapeHtml(text).replaceAll('\n', '<br>')
    return `<${tag}${colSpan > 1 ? ` colspan="${colSpan}"` : ''}${rowSpan > 1 ? ` rowspan="${rowSpan}"` : ''}${className ? ` class="${className}"` : ''} style="font-family:'Times New Roman';font-size:11pt;${style}"><font face="Times New Roman" style="font-family:'Times New Roman';font-size:11pt">${content}</font></${tag}>`
  }
  const contractText = [value('contractNo'), printVoucherDate(value('contractDate'))].filter(Boolean).join(' - ')
  const customsText = [value('customsDeclarationNo'), printVoucherDate(value('customsDeclarationDate'))].filter(Boolean).join(' - ')
  const invoiceText = [value('invoiceNo'), printVoucherDate(value('invoiceDate'))].filter(Boolean).join(' - ')
  const numberToVietnameseWords = input => {
    const number = Math.max(0, Math.round(input))
    if (!number) return 'Không đồng'
    const ones = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín']
    const scales = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ']
    const readGroup = (group, forceHundreds) => {
      const hundreds = Math.floor(group / 100)
      const tens = Math.floor((group % 100) / 10)
      const units = group % 10
      const words = []
      if (hundreds || forceHundreds) words.push(`${ones[hundreds]} trăm`)
      if (tens > 1) {
        words.push(`${ones[tens]} mươi`)
        if (units === 1) words.push('mốt')
        else if (units === 5) words.push('lăm')
        else if (units) words.push(ones[units])
      } else if (tens === 1) {
        words.push('mười')
        if (units === 5) words.push('lăm')
        else if (units) words.push(ones[units])
      } else if (units) {
        if (hundreds || forceHundreds) words.push('lẻ')
        words.push(ones[units])
      }
      return words.join(' ')
    }
    const groups = []
    let remainder = number
    while (remainder > 0) {
      groups.push(remainder % 1000)
      remainder = Math.floor(remainder / 1000)
    }
    const highest = groups.length - 1
    return groups
      .map((group, index) => ({ group, index }))
      .filter(({ group }) => group)
      .reverse()
      .map(({ group, index }) => `${readGroup(group, index < highest)} ${scales[index]}`.trim())
      .join(' ')
      .replace(/^./, first => first.toLocaleUpperCase('vi-VN')) + ' đồng'
  }
  const itemRows = voucherRows.map((row, index) => {
    const unitIndex = isIssue ? 7 : 9
    const itemName = row.cells[3]?.textContent.trim() || ''
    const color = row.cells[4]?.textContent.trim() || ''
    const quantity = row.cells[10]?.textContent.trim() || ''
    return `<tr class="voucher-items">${cell(index + 1)}${cell([itemName, color && `Màu: ${color}`].filter(Boolean).join(' · '), { className: 'description' })}${cell(row.cells[2]?.textContent.trim())}${cell(row.cells[unitIndex]?.textContent.trim())}${cell(quantity)}${cell(quantity)}${cell(row.cells[11]?.textContent.trim())}${cell(row.cells[12]?.textContent.trim())}</tr>`
  }).join('')
  const amount = document.querySelector('#totalAmount').textContent.trim() || '0'
  const subtotal = parseTableNumber(amount)
  const taxAmount = Math.round(subtotal * 0.08)
  const totalAmount = subtotal + taxAmount
  const taxText = taxAmount.toLocaleString('vi-VN')
  const totalText = totalAmount.toLocaleString('vi-VN')
  const amountWords = numberToVietnameseWords(totalAmount)
  const title = isIssue ? 'PHIẾU XUẤT KHO' : 'PHIẾU NHẬP KHO'
   const formNumber = isIssue ? 'Mẫu số 02 – VT' : 'Mẫu số 01 – VT'
  const formCircular = isIssue
    ? '(Ban hành theo Thông tư số 99/2025/TT-BTC\nngày 27/10/2025 của Bộ Tài Chính)'
    : '(Ban hành theo TT số: 99/2025/TT-BTC) · ngày 27/10/2025 của Bộ trưởng BTC'
  const partnerLabel = isIssue ? 'Họ tên người nhận hàng:' : 'Họ tên người giao hàng:'
  const warehouseLabel = isIssue ? 'Xuất tại kho:' : 'Nhập tại kho:'
  const siteAddress = warehouseSites.find(site => site.siteCode.toLocaleUpperCase('vi') === document.querySelector('#warehousePicker').value.toLocaleUpperCase('vi'))?.address || ''
  const excelColumnWidths = [56, 336, 154, 84, 91, 91, 126, 154]
  const signatureWidth = excelColumnWidths.reduce((sum, width) => sum + width, 0)
  const signatureBaseWidth = Math.floor(signatureWidth / 6)
  const signatureWidths = Array.from({ length: 6 }, (_, index) =>
    signatureBaseWidth + (index < signatureWidth % 6 ? 1 : 0)
  )
  const signatureCols = `<colgroup>${signatureWidths.map(width => `<col width="${width}" style="width:${width}px">`).join('')}</colgroup>`
  const signatureCell = (text, index, className = '') => {
    const width = signatureWidths[index]
    const content = className.includes('strong') ? `<strong>${escapeHtml(text)}</strong>` :
      className.includes('italic') ? `<i>${escapeHtml(text)}</i>` : escapeHtml(text)
    return `<td width="${width}" style="width:${width}px;min-width:${width}px;max-width:${width}px;text-align:center;font-family:'Times New Roman';font-size:11pt">${content}</td>`
  }
  const rowsHtml = [
    `<tr>${cell('Đơn vị: CÔNG TY CỔ PHẦN AN HƯNG', { colSpan: 4, className: 'left strong' })}${cell(formNumber, { colSpan: 4, className: 'center strong form-reference', style: 'text-align:center;vertical-align:middle;line-height:1.25' })}</tr>`,
    `<tr>${cell('', { colSpan: 4 })}${cell(formCircular, { colSpan: 4, className: 'center form-reference', style: 'text-align:center;vertical-align:middle;line-height:1.25' })}</tr>`,
    `<tr>${cell(title, { colSpan: 8, className: 'title' })}</tr>`,
    `<tr>${cell('', { colSpan: 2 })}${cell(printVoucherDate(voucherDate, true), { colSpan: 4, className: 'center' })}${cell(`Nợ: ${accounts(accountColumns.debit)}`, { colSpan: 2 })}</tr>`,
    `<tr>${cell('', { colSpan: 2 })}${cell(`Số: ${value('voucherNo')}`, { colSpan: 4, className: 'center' })}${cell(`Có: ${accounts(accountColumns.credit)}`, { colSpan: 2 })}</tr>`,
    `<tr>${cell('', { colSpan: 2 })}${cell('Liên 1: Lưu thanh toán', { colSpan: 4, className: 'center' })}${cell('', { colSpan: 2 })}</tr>`,
    `<tr>${cell(`${partnerLabel} ${value('senderName')}`, { colSpan: 8, className: 'left' })}</tr>`,
    `<tr>${cell(`Địa chỉ: ${value('senderAddress')}`, { colSpan: 8, className: 'left' })}</tr>`,
     `<tr>${cell(`Theo chứng từ: ${customsText ? `Tờ khai: ${customsText}` : ''}${invoiceText ? ` · Hóa đơn: ${invoiceText}` : ''}${contractText ? ` · Hợp đồng: ${contractText}` : ''}`, { colSpan: 8, className: 'left' })}</tr>`,
    `<tr>${cell(`Lý do ${isIssue ? 'xuất' : 'nhập'} kho: ${value('receiptDescription')} · Người vận chuyển: ${value('transporterName')}`, { colSpan: 8, className: 'left' })}</tr>`,
    `<tr>${cell(`${warehouseLabel} ${warehouse}`, { colSpan: 4, className: 'left' })}${cell(`Địa điểm: ${siteAddress}`, { colSpan: 4, className: 'left' })}</tr>`,
    `<tr class="table-head">${cell('STT', { tag: 'th', rowSpan: 2 })}${cell('Tên nhãn hiệu, quy cách phẩm chất vật tư, dụng cụ, sản phẩm, hàng hóa', { tag: 'th', rowSpan: 2 })}${cell('Mã số', { tag: 'th', rowSpan: 2 })}${cell('Đơn vị tính', { tag: 'th', rowSpan: 2 })}${cell('Số lượng', { tag: 'th', colSpan: 2 })}${cell(`Đơn giá (${currency})`, { tag: 'th', rowSpan: 2 })}${cell(`Thành tiền (${currency})`, { tag: 'th', rowSpan: 2 })}</tr>`,
    `<tr class="table-head">${cell('Yêu cầu', { tag: 'th' })}${cell(isIssue ? 'Thực xuất' : 'Thực nhập', { tag: 'th' })}</tr>`,
    `<tr class="letters">${['A', 'B', 'C', 'D', '1', '2', '3', '4'].map(text => cell(text, { tag: 'th' })).join('')}</tr>`,
    itemRows || `<tr class="voucher-items">${Array.from({ length: 8 }, () => cell('')).join('')}</tr>`,
    `<tr class="total">${cell('')}${cell('Cộng tiền hàng', { colSpan: 6, className: 'left strong' })}${cell(amount, { className: 'right strong' })}</tr>`,
    `<tr class="total">${cell('')}${cell('Thuế suất 8%', { colSpan: 6, className: 'left strong' })}${cell(taxText, { className: 'right strong' })}</tr>`,
    `<tr class="total">${cell('')}${cell('Tổng thanh toán', { colSpan: 6, className: 'left strong' })}${cell(totalText, { className: 'right strong' })}</tr>`,
    `<tr class="amount-words">${cell(`Tổng số tiền (viết bằng chữ): ${amountWords}`, { colSpan: 8, className: 'left strong' })}</tr>`,
    `<tr class="signed-date">${cell(printVoucherDate(voucherDate, true), { colSpan: 8, className: 'right' })}</tr>`,
    `<tr class="signatures"><td colspan="8"><table class="signature-table" width="${signatureWidth}" style="width:${signatureWidth}px;table-layout:fixed">${signatureCols}<tbody><tr>${['Người lập phiếu', isIssue ? 'Người nhận hàng' : 'Người giao hàng', 'Thủ kho', 'Phụ trách bộ phận', 'Kế toán trưởng', 'Thủ trưởng đơn vị'].map((text, index) => signatureCell(text, index, 'strong')).join('')}</tr></tbody></table></td></tr>`,
    `<tr class="signatures"><td colspan="8"><table class="signature-table" width="${signatureWidth}" style="width:${signatureWidth}px;table-layout:fixed">${signatureCols}<tbody><tr>${Array.from({ length: 6 }, (_, index) => signatureCell('(Ký, họ tên)', index, 'italic')).join('')}</tr></tbody></table></td></tr>`,
  ].join('')
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>
    @page Section1{size:841.9pt 595.3pt;margin:28.3pt;mso-page-orientation:landscape;mso-paper-size:9}
    div.Section1{page:Section1}
    *{font-family:"Times New Roman",serif!important}
    body{margin:0;font-family:"Times New Roman",serif;font-size:11pt;color:#111}
    table{width:869px;border-collapse:collapse;table-layout:fixed;mso-fit-to-page:yes}
    col{mso-width-source:userset}
    td,th{border:0;padding:4px;vertical-align:middle;mso-number-format:"\\@"}
    .table-head th,.letters th,.voucher-items td,.total td{border:1px solid #777}
    .left{text-align:left}.center{text-align:center}.right{text-align:right}.strong{font-weight:bold}.italic{font-style:italic}
    .title{font-weight:bold;font-size:11pt;text-align:center;padding:7px}
    .table-head th{text-align:center;white-space:normal;height:34px}
    .letters th{text-align:center;font-style:italic;height:20px}
    .description{text-align:left;white-space:normal;word-break:break-word}
    .total{font-weight:bold}.no-border{border-left-color:#fff;border-right-color:#fff}
    .signatures>td{border:0;padding:0}
    .signature-table{width:100%;table-layout:fixed}
    .signature-table td{height:24px;border:0;padding:2px 0;text-align:center}
    .signatures:last-child .signature-table td{height:30px;vertical-align:top}
  </style></head><body><div class="Section1"><table><colgroup>${excelColumnWidths.map(width => `<col width="${width}" style="width:${width}px">`).join('')}</colgroup><tbody>${rowsHtml}</tbody></table></div></body></html>`
  const exportContainer = document.createElement('div')
  exportContainer.innerHTML = html
  const exportTable = exportContainer.querySelector('.Section1 > table')
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Quản lý kho'
  const worksheet = workbook.addWorksheet(isIssue ? 'Phiếu xuất kho' : 'Phiếu nhập kho', {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.25, right: 0.25, top: 0.35, bottom: 0.35, header: 0.15, footer: 0.15 },
    },
    views: [{ showGridLines: true }],
  })
  worksheet.columns = [8, 48, 22, 12, 13, 13, 18, 22].map(width => ({ width }))
  const sourceRows = [...exportTable.tBodies[0].rows]
  const occupiedThrough = Array(8).fill(0)
  sourceRows.forEach((sourceRow, sourceIndex) => {
    const rowNumber = sourceIndex + 1
    const row = worksheet.getRow(rowNumber)
    row.height = sourceRow.classList.contains('table-head') ? 34 : 22
    if (sourceRow.classList.contains('signatures')) {
      const signatureCells = [...sourceRow.querySelectorAll('.signature-table tr')].flatMap(line => [...line.cells])
      const spans = [[1, 2], [3, 3], [4, 4], [5, 6], [7, 7], [8, 8]]
      row.height = 36
      signatureCells.forEach((sourceCell, index) => {
        const [startColumn, endColumn] = spans[index] || [index + 1, index + 1]
        row.getCell(startColumn).value = sourceCell.textContent.trim()
        if (endColumn > startColumn)
          worksheet.mergeCells(rowNumber, startColumn, rowNumber, endColumn)
        row.getCell(startColumn).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
        row.getCell(startColumn).font = {
          name: 'Times New Roman', size: 11,
          bold: sourceCell.querySelector('strong') !== null,
          italic: sourceCell.querySelector('i') !== null,
        }
      })
      return
    }
    const inheritedThrough = occupiedThrough.slice()
    let column = 1
    ;[...sourceRow.cells].forEach(sourceCell => {
      while (column <= 8 && inheritedThrough[column - 1] >= rowNumber) column += 1
      if (column > 8) return
      const colSpan = Math.max(1, sourceCell.colSpan || 1)
      const rowSpan = Math.max(1, sourceCell.rowSpan || 1)
      const endColumn = Math.min(8, column + colSpan - 1)
      const endRow = rowNumber + rowSpan - 1
      const target = row.getCell(column)
      const text = (sourceCell.innerText || sourceCell.textContent).trim()
      const numericItemCell = sourceRow.classList.contains('voucher-items') && [5, 6, 7, 8].includes(column)
      const numericTotalCell = sourceRow.classList.contains('total') && column === 8
      target.value = (numericItemCell || numericTotalCell) && text
        ? parseVoucherExportNumber(text)
        : text
      if (colSpan > 1 || rowSpan > 1)
        worksheet.mergeCells(rowNumber, column, endRow, endColumn)
      for (let covered = column; covered <= endColumn; covered += 1)
        occupiedThrough[covered - 1] = Math.max(occupiedThrough[covered - 1], endRow)
      column = endColumn + 1
    })
    row.eachCell({ includeEmpty: true }, cell => {
      const isAmountWords = sourceRow.classList.contains('amount-words')
      const cellText = String(cell.value ?? '')
      const isLeftLabel = /^(Đơn vị:|Bộ phận:|Họ tên người|Địa chỉ:|Theo chứng từ:|Lý do |Nhập tại kho:|Xuất tại kho:|Cộng tiền hàng|Thuế suất|Tổng thanh toán)/i.test(cellText)
      cell.font = {
        name: 'Times New Roman', size: 11,
        bold: sourceRow.classList.contains('table-head') || sourceRow.classList.contains('letters') || sourceRow.classList.contains('total') || sourceRow.classList.contains('title') || cellText.startsWith('Đơn vị:') || cellText.startsWith('Mẫu số'),
        italic: isAmountWords || sourceRow.classList.contains('signatures'),
      }
      cell.alignment = {
        vertical: 'middle',
        horizontal: isLeftLabel || (sourceRow.classList.contains('voucher-items') && cell.col === 2)
          ? 'left'
          : sourceRow.classList.contains('signed-date') || (sourceRow.classList.contains('total') && cell.col === 8)
            ? 'right'
            : 'center',
        wrapText: true,
      }
      if ([...sourceRow.classList].some(name => ['table-head', 'letters', 'voucher-items', 'total'].includes(name))) {
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF777777' } },
          bottom: { style: 'thin', color: { argb: 'FF777777' } },
          left: { style: 'thin', color: { argb: 'FF777777' } },
          right: { style: 'thin', color: { argb: 'FF777777' } },
        }
      }
      if (typeof cell.value === 'number')
        cell.numFmt = Number.isInteger(cell.value) ? '#,##0' : '#,##0.####'
    })
    if (sourceRow.classList.contains('voucher-items')) {
      let wrappedLines = 1
      row.eachCell(cell => {
        const text = String(cell.value ?? '')
        if (!text) return
        const width = worksheet.columns[cell.col - 1]?.width || 10
        const lines = text.split(/\r?\n/).reduce(
          (count, part) => count + Math.max(1, Math.ceil(part.length / Math.max(6, width - 2))),
          0
        )
        wrappedLines = Math.max(wrappedLines, lines)
      })
      row.height = Math.max(22, wrappedLines * 16 + 6)
    }
  })
  worksheet.pageSetup.printArea = `A1:H${sourceRows.length}`
  const prefix = isIssue ? 'PX' : 'PN'
  const buffer = await workbook.xlsx.writeBuffer()
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }))
  link.download = `${value('voucherNo') || `${prefix}-phieu-kho`}.xlsx`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  } catch (error) {
    notify(`Không thể xuất Excel: ${error.message}`)
  }
})

const voucherStoreKey = 'quanlykho-vouchers'
const voucherSearchDialog = document.querySelector('#voucherSearchDialog')
const voucherStatus = document.querySelector('.new-status')
let currentSavedId = null

function readVouchers() {
  try {
    const records = JSON.parse(localStorage.getItem(voucherStoreKey) || '[]')
    return Array.isArray(records) ? records : []
  } catch {
    return []
  }
}

async function deleteDatabaseVoucher(type, voucherNo) {
  if (currentUser?.role !== 'admin') return
  if (!window.confirm(`Bạn có chắc muốn xóa phiếu ${voucherNo}?`)) return
  const endpoint = type === 'in' ? 'inventory-receipts' : 'inventory-issues'
  try {
    const response = await fetch(
      apiUrl(`/api/${endpoint}/${encodeURIComponent(voucherNo)}`),
      { method: 'DELETE' }
    )
    const result = await readApiJson(response, 'xóa chứng từ')
    if (!response.ok || !result.success)
      throw new Error(result.error || 'Không thể xóa chứng từ.')
    notify(result.message || `Đã xóa phiếu ${voucherNo}.`)
    const query = document.querySelector('#voucherSearchInput').value.trim()
    if (type === 'in') await searchDatabaseReceipts(query)
    else await searchDatabaseIssues(query)
    if (documentNumber().toLocaleUpperCase('vi') === voucherNo.toLocaleUpperCase('vi')) {
      currentSavedId = null
      voucherStatus.textContent = 'Chưa ghi'
    }
  } catch (error) {
    notify(apiErrorMessage(error, 'Không thể xóa chứng từ.'))
  }
}

function appendDatabaseVoucherResult(list, record, type, counterparty) {
  const row = document.createElement('div')
  row.className = 'voucher-search-row'
  const openButton = document.createElement('button')
  openButton.type = 'button'
  openButton.className = 'voucher-search-open'
  openButton.innerHTML = '<strong></strong><span></span><small></small>'
  openButton.querySelector('strong').textContent = record.voucherNo
  openButton.querySelector('span').textContent = record[counterparty] || (type === 'in' ? 'Nhà cung cấp' : 'Người nhận hàng')
  openButton.querySelector('small').textContent = `TK: ${record.createdBy || 'Không rõ'}`
  openButton.addEventListener('click', () =>
    type === 'in' ? loadReceiptVoucher(record) : loadIssueVoucher(record)
  )
  row.append(openButton)
  if (currentUser?.role === 'admin') {
    const deleteButton = document.createElement('button')
    deleteButton.type = 'button'
    deleteButton.className = 'voucher-search-delete'
    deleteButton.textContent = 'Xóa'
    deleteButton.setAttribute('aria-label', `Xóa phiếu ${record.voucherNo}`)
    deleteButton.addEventListener('click', () => deleteDatabaseVoucher(type, record.voucherNo))
    row.append(deleteButton)
  }
  list.append(row)
}

function writeVouchers(records) {
  try {
    localStorage.setItem(voucherStoreKey, JSON.stringify(records))
    return true
  } catch {
    notify('Không thể lưu phiếu. Bộ nhớ trình duyệt có thể đã đầy.')
    return false
  }
}

function documentType() {
  return document.querySelector('.page').dataset.documentType || 'in'
}
function documentNumber() {
  return document.querySelector('.voucher').value.trim()
}
function fieldControls() {
  return [
    ...document.querySelectorAll(
      '.general-box input, .general-box select, .declaration-box input, .declaration-box select, .document-box input, .document-box select, #otherPage input, #otherPage select'
    ),
  ]
}

function captureVoucher(status = 'Đã ghi') {
  return {
    id: currentSavedId || `${documentType()}:${documentNumber()}`,
    type: documentType(),
    number: documentNumber(),
    status,
    savedAt: new Date().toISOString(),
    columnLayout: 'color-after-item-name',
    fields: fieldControls().map(control => ({
      value: control.value,
      checked: control.type === 'checkbox' ? control.checked : undefined,
    })),
    rows: rows().map(row => [...row.cells].map(cell => cell.textContent)),
    activeTab: document.querySelector('.tab.active')?.dataset.tab || 'general',
  }
}

function normalizeStoredRow(values, type, columnLayout) {
  if (columnLayout === 'color-after-item-name') return values
  if (values.length === 12)
    return [...values.slice(0, 4), '', ...values.slice(4)]
  if (values.length >= 13)
    return [...values.slice(0, 4), values[9], ...values.slice(4, 9), ...values.slice(10)]
  return values
}

function saveVoucher(status = 'Đã ghi') {
  if (documentType() === 'in') {
    saveReceipt()
    return true
  }
  if (documentType() === 'out') {
    saveIssue()
    return true
  }
  if (documentType() === 'in') {
    saveReceipt()
    return true
  }
  const number = documentNumber()
  if (!number) {
    notify('Vui lòng nhập số chứng từ trước khi ghi.')
    return false
  }
  const record = captureVoucher(status)
  const records = readVouchers()
  const index = records.findIndex(
    item =>
      item.id === record.id ||
      (item.type === record.type && item.number === number)
  )
  if (index >= 0) records[index] = record
  else records.push(record)
  if (!writeVouchers(records)) return false
  currentSavedId = record.id
  voucherStatus.textContent = status
  notify(
    status === 'Đã ghi sổ'
      ? 'Đã ghi sổ chứng từ.'
      : 'Đã lưu chứng từ trên trình duyệt.'
  )
  return true
}

async function nextNumber(type) {
  const query = new URLSearchParams({
    type,
    currentVoucherNo: documentType() === type ? documentNumber() : '',
  })
  const response = await fetch(apiUrl(`/api/inventory-vouchers/next-number?${query}`))
  const result = await readApiJson(response, 'lấy số chứng từ tiếp theo')
  if (!response.ok || !result.success)
    throw new Error(result.error || 'Không thể lấy số chứng từ tiếp theo.')
  return result.data.voucherNo
}

async function refreshNextVoucherNumber(type) {
  const input = document.querySelector('.voucher')
  input.value = ''
  input.placeholder = 'Đang lấy số chứng từ...'
  try {
    const number = await nextNumber(type)
    if (currentSavedId || documentType() !== type) return
    input.value = number
    input.placeholder = ''
  } catch (error) {
    if (documentType() !== type || currentSavedId) return
    input.placeholder = 'Không tải được số chứng từ'
    notify(apiErrorMessage(error, 'Không thể lấy số chứng từ từ database.'))
  }
}

async function createVoucher(copyCurrent) {
  const type = documentType()
  const copiedRecord = copyCurrent ? captureVoucher('Nháp') : null
  const newButton = document.querySelector('#newVoucher')
  newButton.disabled = true
  let newNumber
  try {
    newNumber = await nextNumber(type)
  } catch (error) {
    notify(apiErrorMessage(error, 'Không thể lấy số chứng từ tiếp theo.'))
    return
  } finally {
    newButton.disabled = false
  }
  const controls = fieldControls()
  controls.forEach(control => {
    if (control.type === 'checkbox') control.checked = false
    else control.value = ''
  })
  document.querySelector('#senderPicker').value = ''
  document.querySelector('#warehousePicker').value =
    currentUser?.role === 'warehouse' ? currentUser.warehouseCode : ''
  document.querySelector('#warehouseName').value =
    currentUser?.role === 'warehouse'
      ? warehouseNames[currentUser.warehouseCode] || currentUser.warehouseCode
      : ''
  document.querySelector('#currencyCode').value = 'VND'
  exchangeRateInput.value = '1'
  exchangeRateInput.readOnly = true
  document.querySelector('#voucherType').value =
    type === 'out' ? 'Sản xuất' : 'Thành phẩm sản xuất'
  document.querySelector('#goodsType').value =
    type === 'out' ? 'Sản phẩm' : 'Nguyên liệu'
  document.querySelector('.voucher').value = newNumber
  const firstRow = rows()[0]
  tableBody.replaceChildren(firstRow)
  firstRow
    .querySelectorAll('[contenteditable="true"]')
    .forEach(cell => (cell.textContent = ''))
  firstRow.querySelector('.amount').textContent = ''
  if (copyCurrent) {
    copiedRecord.rows.forEach((values, index) => {
      if (index > 0) copyRow()
      const row = rows()[index]
      const compatibleValues = normalizeStoredRow(
        values,
        copiedRecord.type,
        copiedRecord.columnLayout
      )
      compatibleValues.forEach((value, cellIndex) => {
        if (!row.cells[cellIndex]) return
        if (cellIndex === 6) configureLinkedWarehouseCell(row.cells[cellIndex], value)
        else row.cells[cellIndex].textContent = value
      })
    })
  }
  currentSavedId = null
  isVoucherDirty = false
  voucherStatus.textContent = 'Nhập mới phiếu'
  document.querySelector('#closedState').classList.add('hidden')
  document.querySelector('.page').classList.remove('hidden')
  recalculate()
  notify(
    copyCurrent ? 'Đã sao chép phiếu thành chứng từ mới.' : 'Đã tạo phiếu mới.'
  )
}

function loadVoucher(record) {
  changePage(record.type)
  fieldControls().forEach((control, index) => {
    const field = record.fields[index]
    if (!field) return
    control.value = field.value
    if (control.type === 'checkbox') control.checked = Boolean(field.checked)
  })
  tableBody.replaceChildren()
  ;(record.rows || []).forEach(values => {
    const row = document.createElement('tr')
    row.className = 'item-row'
    const compatibleValues = normalizeStoredRow(
      values,
      record.type,
      record.columnLayout
    )
    const warehouseColumn = 6
    compatibleValues.forEach((value, index) => {
      const cell = document.createElement('td')
      if (index === warehouseColumn) configureLinkedWarehouseCell(cell, value)
      else {
        cell.textContent = value
      }
      if (
        index >= 2 &&
        index <= 11 &&
        index !== 12 &&
        index !== warehouseColumn
      )
        cell.contentEditable = 'true'
      if (index === 0) cell.className = 'row-marker'
      if (index === 10) cell.className = 'quantity'
      if (index === 11) cell.className = 'price'
      if (index === 12) cell.className = 'amount'
      row.append(cell)
    })
    tableBody.append(row)
  })
  if (!rows().length) copyRow()
  currentSavedId = record.id
  voucherStatus.textContent = record.status || 'Đã ghi'
  const tab = document.querySelector(
    `.tab[data-tab="${record.activeTab || 'general'}"]`
  )
  tab?.click()
  voucherSearchDialog.close()
  recalculate()
  notify(`Đã mở chứng từ ${record.number}.`)
}

function storedVoucherUnitPrice(item) {
  const unitPrice = Number(item.unitPrice) || 0
  const quantity = Number(item.quantity) || 0
  const amount = Number(item.amount) || 0
  return unitPrice || (quantity ? amount / quantity : 0)
}

function loadReceiptVoucher(record) {
  const set = (id, value) => {
    const control = document.getElementById(id)
    if (!control) return
    if (
      id === 'goodsType' &&
      value === 'Sản phẩm' &&
      !Array.from(control.options).some(option => option.value === value)
    ) {
      control.add(new Option('Sản phẩm (dữ liệu cũ)', value))
    }
    control.value = value ?? ''
  }
  set('senderName', record.delivererName)
  set('senderAddress', record.address)
  set('transporterName', record.transporterName)
  set('receiptDescription', record.description)
  set('warehousePicker', record.warehouseCode)
  set('warehouseName', record.warehouseCode)
  set('customsDeclarationNo', record.customsDeclarationNo)
  set('customsDeclarationDate', record.customsDeclarationDate)
  set('contractNo', record.contractNo)
  set('contractDate', record.contractDate)
  set('invoiceNo', record.invoiceNo)
  set('invoiceDate', record.invoiceDate)
  set('voucherNo', record.voucherNo)
  set('voucherDate', record.voucherDate)
  set('originalVoucherNo', record.originalVoucherNo)
  set('originalVoucherDate', record.originalVoucherDate)
  set('voucherType', record.receiptType)
  set('goodsType', record.itemType)
  set('currencyCode', record.currency || 'VND')
  exchangeRateInput.value = String(record.exchangeRate || 1)
  document.querySelector('#isSelfSupplied').checked = Boolean(
    record.isSelfSupplied
  )
  const template = document.querySelector('#itemsTable tbody .item-row')
  tableBody.replaceChildren()
  for (const item of record.items || []) {
    const row = template.cloneNode(true)
    const warehouseColumn = 6
    const values = [
      '',
      '',
      item.itemCode,
      item.itemName,
      item.color || '',
      item.ecusItemCode,
      item.warehouseCode,
      item.debitAccount,
      item.creditAccount,
      item.unit,
      String(item.quantity ?? ''),
      String(storedVoucherUnitPrice(item)),
      '',
    ]
    values.forEach((value, index) => {
      if (index === warehouseColumn)
        configureLinkedWarehouseCell(row.cells[index], value)
      else row.cells[index].textContent = value
    })
    tableBody.append(row)
  }
  if (!tableBody.children.length) tableBody.append(template)
  currentSavedId = `in:${record.voucherNo}`
  isVoucherDirty = false
  voucherStatus.textContent = record.status || 'Đã ghi'
  voucherSearchDialog.close()
  recalculate()
  notify(`Đã mở chứng từ ${record.voucherNo}.`)
}

async function searchDatabaseReceipts(query) {
  const list = document.querySelector('#voucherSearchResults')
  try {
    const response = await fetch(
      apiUrl(`/api/inventory-receipts?q=${encodeURIComponent(query)}`)
    )
    const result = await readApiJson(response, 'tìm phiếu nhập kho')
    if (!response.ok || !result.success)
      throw new Error(result.error || 'Không thể tìm chứng từ.')
    const records = result.data || []
    list.replaceChildren()
    if (!records.length) {
      list.textContent = 'Không tìm thấy chứng từ trong cơ sở dữ liệu.'
      list.className = 'voucher-search-results empty'
      return
    }
    list.className = 'voucher-search-results'
    records.forEach(record => appendDatabaseVoucherResult(list, record, 'in', 'delivererName'))
  } catch (error) {
    list.textContent = apiErrorMessage(
      error,
      'Không thể tìm chứng từ trong cơ sở dữ liệu.'
    )
    list.className = 'voucher-search-results empty'
  }
}

async function saveIssue() {
  const payload = receiptPayload()
  payload.receiverName = document.querySelector('#senderName').value
  payload.supplierAddress = document.querySelector('#senderAddress').value
  if (!payload.voucherNo.trim() || !payload.voucherDate) {
    notify('Vui lòng nhập số và ngày chứng từ.')
    return
  }
  if (
    !payload.items.length ||
    payload.items.some(item => !item.itemCode.trim())
  ) {
    notify('Vui lòng nhập ít nhất một dòng hàng và mã hàng.')
    return
  }
  const button = document.querySelector('#saveVoucher')
  button.disabled = true
  button.textContent = 'Đang ghi...'
  try {
    const response = await fetch(apiUrl('/api/inventory-issues'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const result = await response.json().catch(() => {
      throw new Error(
        'Máy chủ dữ liệu chưa hỗ trợ lưu phiếu xuất. Hãy khởi động lại máy chủ bằng lệnh npm start rồi tải lại trang.'
      )
    })
    if (!response.ok || !result.success)
      throw new Error(result.error || 'Không thể lưu phiếu xuất kho.')
    currentSavedId = `out:${result.data.voucherNo}`
    isVoucherDirty = false
    voucherStatus.textContent = 'Đã ghi'
    notify(`Đã ghi phiếu xuất ${result.data.voucherNo} vào cơ sở dữ liệu.`)
  } catch (error) {
    notify(apiErrorMessage(error, 'Không thể lưu phiếu xuất kho.'))
  } finally {
    button.disabled = false
    button.textContent = '▣ Ghi'
  }
}

async function searchDatabaseIssues(query) {
  const list = document.querySelector('#voucherSearchResults')
  try {
    const response = await fetch(
      apiUrl(`/api/inventory-issues?q=${encodeURIComponent(query)}`)
    )
    const result = await readApiJson(response, 'tìm phiếu xuất kho')
    if (!response.ok || !result.success)
      throw new Error(result.error || 'Không thể tìm phiếu xuất.')
    list.replaceChildren()
    if (!result.data?.length) {
      list.textContent = 'Không tìm thấy phiếu xuất trong cơ sở dữ liệu.'
      list.className = 'voucher-search-results empty'
      return
    }
    list.className = 'voucher-search-results'
    result.data.forEach(record => appendDatabaseVoucherResult(list, record, 'out', 'receiverName'))
  } catch (error) {
    list.textContent = apiErrorMessage(
      error,
      'Không thể tìm phiếu xuất trong cơ sở dữ liệu.'
    )
    list.className = 'voucher-search-results empty'
  }
}

function loadIssueVoucher(record) {
  const set = (id, value) => {
    const control = document.getElementById(id)
    if (!control) return
    if (
      id === 'goodsType' &&
      value === 'Sản phẩm' &&
      !Array.from(control.options).some(option => option.value === value)
    ) {
      control.add(new Option('Sản phẩm (dữ liệu cũ)', value))
    }
    control.value = value ?? ''
  }
  set('senderName', record.receiverName)
  set('senderAddress', record.address)
  set('transporterName', record.transporterName)
  set('receiptDescription', record.description)
  set('warehousePicker', record.warehouseCode)
  set('warehouseName', record.warehouseCode)
  set('customsDeclarationNo', record.customsDeclarationNo)
  set('customsDeclarationDate', record.customsDeclarationDate)
  set('contractNo', record.contractNo)
  set('contractDate', record.contractDate)
  set('invoiceNo', record.invoiceNo)
  set('invoiceDate', record.invoiceDate)
  set('voucherNo', record.voucherNo)
  set('voucherDate', record.voucherDate)
  set('originalVoucherNo', record.originalVoucherNo)
  set('originalVoucherDate', record.originalVoucherDate)
  set('voucherType', record.receiptType)
  set('goodsType', record.itemType)
  set('currencyCode', record.currency || 'VND')
  exchangeRateInput.value = String(record.exchangeRate || 1)
  document.querySelector('#isSelfSupplied').checked = Boolean(
    record.isSelfSupplied
  )
  const template = document.querySelector('#itemsTable tbody .item-row')
  tableBody.replaceChildren()
  ;(record.items || []).forEach(item => {
    const row = template.cloneNode(true)
    const warehouseColumn = 6
    const values = [
      '',
      '',
      item.itemCode,
      item.itemName,
      item.color || '',
      item.ecusItemCode,
      item.warehouseCode,
      item.unit,
      item.debitAccount,
      item.creditAccount,
      String(item.quantity ?? ''),
      String(storedVoucherUnitPrice(item)),
      '',
    ]
    values.forEach((value, index) => {
      if (index === warehouseColumn)
        configureLinkedWarehouseCell(row.cells[index], value)
      else row.cells[index].textContent = value
    })
    tableBody.append(row)
  })
  if (!tableBody.children.length) tableBody.append(template)
  currentSavedId = `out:${record.voucherNo}`
  isVoucherDirty = false
  voucherStatus.textContent = record.status || 'Đã ghi'
  voucherSearchDialog.close()
  recalculate()
  notify(`Đã mở phiếu xuất ${record.voucherNo}.`)
}

function renderVoucherSearch() {
  const query = document
    .querySelector('#voucherSearchInput')
    .value.trim()
    .toLocaleLowerCase('vi')
  const list = document.querySelector('#voucherSearchResults')
  const records = (
    currentUser?.role === 'warehouse' ? [] : readVouchers()
  ).filter(
    item =>
      item.type === documentType() &&
      `${item.number} ${item.fields?.[0]?.value || ''}`
        .toLocaleLowerCase('vi')
        .includes(query)
  )
  list.replaceChildren()
  if (!records.length) {
    list.textContent = 'Không tìm thấy chứng từ đã lưu.'
    list.className = 'voucher-search-results empty'
    return
  }
  list.className = 'voucher-search-results'
  records
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
    .forEach(record => {
      const button = document.createElement('button')
      button.type = 'button'
      button.innerHTML = `<strong></strong><span></span><small></small>`
      button.querySelector('strong').textContent = record.number
      button.querySelector('span').textContent =
        record.fields?.[0]?.value || 'Chưa nhập người giao/nhận'
      button.querySelector('small').textContent = record.status || 'Đã ghi'
      button.addEventListener('click', () => loadVoucher(record))
      list.append(button)
    })
}

document
  .querySelector('#saveVoucher')
  .addEventListener('click', () => saveVoucher())
document.querySelector('#searchBtn').addEventListener('click', () => {
  document.querySelector('#voucherSearchInput').value = ''
  voucherSearchDialog.showModal()
  document.querySelector('#voucherSearchInput').focus()
  if (documentType() === 'in' || documentType() === 'out') {
    const list = document.querySelector('#voucherSearchResults')
    list.replaceChildren()
    list.textContent = 'Đang tải chứng từ từ cơ sở dữ liệu...'
    list.className = 'voucher-search-results empty'
    if (documentType() === 'in') searchDatabaseReceipts('')
    else searchDatabaseIssues('')
  } else {
    renderVoucherSearch()
  }
})
document
  .querySelector('#voucherSearchInput')
  .addEventListener('input', event => {
    if (documentType() === 'in')
      searchDatabaseReceipts(event.target.value.trim())
    else if (documentType() === 'out')
      searchDatabaseIssues(event.target.value.trim())
    else renderVoucherSearch()
  })
document
  .querySelector('#closeVoucherSearch')
  .addEventListener('click', () => voucherSearchDialog.close())
async function createSplitVouchers() {
  const button = document.querySelector('#createVoucher')
  const type = documentType()
  const payload = receiptPayload()
  const items = payload.items
  if (!items.length) {
    notify('Chưa có dòng hàng để tách phiếu.')
    return
  }
  if (items.some(item => !item.itemCode.trim())) {
    notify('Mỗi dòng hàng cần có Mã SP trước khi tách phiếu.')
    return
  }
  if (!payload.voucherDate) {
    notify('Vui lòng nhập ngày chứng từ trước khi tách phiếu.')
    return
  }
  if (type === 'out') {
    payload.receiverName = document.querySelector('#senderName').value
    payload.supplierAddress = document.querySelector('#senderAddress').value
  }
  button.disabled = true
  const originalText = button.textContent
  button.textContent = 'Đang tách và lưu...'
  try {
    const response = await fetch(apiUrl('/api/inventory-vouchers/split'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type,
        currentVoucherNo: payload.voucherNo,
        voucher: payload,
      }),
    })
    const result = await readApiJson(response, 'tạo phiếu riêng theo Mã SP')
    if (!response.ok || !result.success)
      throw new Error(result.error || 'Không thể tạo các phiếu riêng.')
    const voucherNumbers = result.data.map(item => item.voucherNo)
    notify(
      `Đã lưu ${voucherNumbers.length} phiếu riêng vào database: ${voucherNumbers.join(', ')}.`
    )
  } catch (error) {
    notify(apiErrorMessage(error, 'Không thể tách phiếu theo Mã SP.'))
  } finally {
    button.disabled = false
    button.textContent = originalText
  }
}

document
  .querySelector('#createVoucher')
  .addEventListener('click', createSplitVouchers)
document.querySelector('#exitBtn').addEventListener('click', () => {
  document.querySelector('.page').classList.add('hidden')
  document.querySelector('.tabs').classList.add('hidden')
  document.querySelector('#closedState').classList.remove('hidden')
})
document.querySelector('#reopenVoucher').addEventListener('click', () => {
  document.querySelector('.page').classList.remove('hidden')
  document.querySelector('.tabs').classList.remove('hidden')
  document.querySelector('#closedState').classList.add('hidden')
})
const requestedPage = new URLSearchParams(window.location.search).get('page')
changePage(['in', 'out', 'report'].includes(requestedPage) ? requestedPage : 'in')
document.querySelector('#helpLink').addEventListener('click', event => {
  event.preventDefault()
  notify(
    'Phím tắt: F5 sao chép dòng · F6 nhập Excel · F8 xóa dòng · F9 chọn hàng · F11 xóa toàn bộ dòng hàng.',
    5000
  )
})
const createWarehouseUserDialog = document.querySelector(
  '#createWarehouseUserDialog'
)
function renderUserWarehouseCheckboxes() {
  const container = document.querySelector('#newUserWarehouses')
  const seenStores = new Set()
  container.replaceChildren()
  for (const site of warehouseSites) {
    const stores = (site.linkedStores || []).filter(store => {
      const key = String(store).trim().toLocaleUpperCase('vi')
      if (!key || seenStores.has(key)) return false
      seenStores.add(key)
      return true
    })
    if (!stores.length) continue
    const group = document.createElement('fieldset')
    group.className = 'warehouse-access-group'
    const legend = document.createElement('legend')
    legend.textContent = site.siteCode
    group.append(legend)
    stores.forEach(store => {
      const label = document.createElement('label')
      const checkbox = document.createElement('input')
      checkbox.type = 'checkbox'
      checkbox.name = 'warehouseCodes'
      checkbox.value = store
      const text = document.createElement('span')
      text.textContent = store
      label.append(checkbox, text)
      group.append(label)
    })
    container.append(group)
  }
  if (!container.childElementCount) {
    const empty = document.createElement('small')
    empty.textContent = 'Chưa tải được danh sách kho liên kết.'
    container.append(empty)
  }
  syncSelectAllWarehouseCodes()
}

function syncSelectAllWarehouseCodes() {
  const selectAll = document.querySelector('#selectAllWarehouseCodes')
  const checkboxes = [...document.querySelectorAll('#newUserWarehouses input[name="warehouseCodes"]')]
  const selectedCount = checkboxes.filter(checkbox => checkbox.checked).length
  selectAll.disabled = checkboxes.length === 0
  selectAll.checked = checkboxes.length > 0 && selectedCount === checkboxes.length
  selectAll.indeterminate = selectedCount > 0 && selectedCount < checkboxes.length
}

document.querySelector('#selectAllWarehouseCodes').addEventListener('change', event => {
  document.querySelectorAll('#newUserWarehouses input[name="warehouseCodes"]')
    .forEach(checkbox => { checkbox.checked = event.currentTarget.checked })
  syncSelectAllWarehouseCodes()
})
document.querySelector('#newUserWarehouses').addEventListener('change', event => {
  if (event.target.matches('input[name="warehouseCodes"]')) syncSelectAllWarehouseCodes()
})

async function loadWarehouseUsersForPasswordReset() {
  const select = document.querySelector('#existingWarehouseUser')
  const response = await fetch(apiUrl('/api/admin/users'))
  const result = await readApiJson(response, 'tải danh sách tài khoản kho')
  if (!response.ok || !result.success)
    throw new Error(result.error || 'Không thể tải danh sách tài khoản kho.')
  select.replaceChildren(new Option('Chọn user', ''))
  result.data.forEach(user => select.add(new Option(user.username, user.id)))
}

document.querySelector('#userManagementBtn').addEventListener('click', async () => {
  document.querySelector('#createWarehouseUserForm').reset()
  document.querySelector('#createUserMessage').textContent = ''
  try {
      await Promise.all([
        loadWarehouseUsersForPasswordReset(),
        (async () => {
          if (!warehouseSites.length) await loadWarehouseSites()
          renderUserWarehouseCheckboxes()
        })(),
      ])
    } catch (error) {
      document.querySelector('#createUserMessage').textContent = apiErrorMessage(
        error,
        'Không thể tải dữ liệu tài khoản.'
      )
    }
  createWarehouseUserDialog.showModal()
})

const loginHistoryDialog = document.querySelector('#loginHistoryDialog')
const loginHistoryRows = document.querySelector('#loginHistoryRows')
async function loadLoginHistory() {
  const message = document.querySelector('#loginHistoryMessage')
  const refreshButton = document.querySelector('#refreshLoginHistory')
  refreshButton.disabled = true
  message.textContent = ''
  loginHistoryRows.replaceChildren(Object.assign(document.createElement('tr'), {
    innerHTML: '<td colspan="5">Đang tải lịch sử...</td>',
  }))
  try {
    const response = await fetch(apiUrl('/api/admin/login-history'))
    const result = await readApiJson(response, 'tải lịch sử đăng nhập')
    if (!response.ok || !result.success) throw new Error(result.error || 'Không thể tải lịch sử đăng nhập.')
    loginHistoryRows.replaceChildren()
    if (!result.data.length) {
      const row = document.createElement('tr')
      const cell = document.createElement('td')
      cell.colSpan = 5
      cell.textContent = 'Chưa có lịch sử đăng nhập.'
      row.append(cell)
      loginHistoryRows.append(row)
      return
    }
    for (const entry of result.data) {
      const row = document.createElement('tr')
      const rawDate = String(entry.createdAt || '').replace(' ', 'T') + 'Z'
      const date = new Date(rawDate)
      const values = [
        Number.isNaN(date.getTime()) ? entry.createdAt : date.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
        entry.username,
        entry.role === 'admin' ? 'Quản trị' : entry.role === 'warehouse' ? 'Kho' : 'Không xác định',
        entry.result === 'success' ? 'Thành công' : 'Thất bại',
        entry.ipAddress || '—',
      ]
      values.forEach((value, index) => {
        const cell = document.createElement('td')
        cell.textContent = String(value ?? '—')
        if (index === 3) cell.className = entry.result === 'success' ? 'login-success' : 'login-failure'
        row.append(cell)
      })
      loginHistoryRows.append(row)
    }
  } catch (error) {
    loginHistoryRows.replaceChildren()
    message.textContent = apiErrorMessage(error, 'Không thể tải lịch sử đăng nhập.')
  } finally {
    refreshButton.disabled = false
  }
}
document.querySelector('#adminLoginHistoryBtn').addEventListener('click', async () => {
  loginHistoryDialog.showModal()
  await loadLoginHistory()
})
document.querySelector('#refreshLoginHistory').addEventListener('click', loadLoginHistory)
document.querySelector('#clearLoginHistory').addEventListener('click', async event => {
  if (!window.confirm('Bạn có chắc muốn xóa toàn bộ lịch sử đăng nhập? Dữ liệu đã xóa không thể khôi phục.')) return
  const button = event.currentTarget
  const message = document.querySelector('#loginHistoryMessage')
  button.disabled = true
  message.textContent = ''
  try {
    const response = await fetch(apiUrl('/api/admin/login-history/clear'), { method: 'POST' })
    const result = await readApiJson(response, 'xóa lịch sử đăng nhập')
    if (!response.ok || !result.success) throw new Error(result.error || 'Không thể xóa lịch sử đăng nhập.')
    await loadLoginHistory()
    message.textContent = `Đã xóa ${result.data.deletedCount} bản ghi lịch sử đăng nhập.`
  } catch (error) {
    message.textContent = apiErrorMessage(error, 'Không thể xóa lịch sử đăng nhập.')
  } finally {
    button.disabled = false
  }
})
document.querySelector('#closeLoginHistory').addEventListener('click', () => loginHistoryDialog.close())
document.querySelector('#dismissLoginHistory').addEventListener('click', () => loginHistoryDialog.close())
document
  .querySelector('#closeCreateUserDialog')
  .addEventListener('click', () => createWarehouseUserDialog.close())
document
  .querySelector('#cancelCreateUser')
  .addEventListener('click', () => createWarehouseUserDialog.close())
document
  .querySelector('#createWarehouseUserForm')
  .addEventListener('submit', async event => {
    event.preventDefault()
    const message = document.querySelector('#createUserMessage')
    const saveButton = document.querySelector('#saveNewUser')
    saveButton.disabled = true
    message.textContent = ''
    try {
      const warehouseCodes = [...document.querySelectorAll('#newUserWarehouses input[name="warehouseCodes"]:checked')]
        .map(input => input.value)
      if (!warehouseCodes.length) throw new Error('Vui lòng chọn ít nhất một kho được thao tác.')
      const response = await fetch(apiUrl('/api/admin/users'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: document.querySelector('#newUsername').value.trim(),
          password: document.querySelector('#newUserPassword').value,
          warehouseCodes,
        }),
      })
      const result = await readApiJson(response, 'tạo tài khoản kho')
      if (!response.ok || !result.success)
        throw new Error(result.error || 'Không thể tạo tài khoản kho.')
      createWarehouseUserDialog.close()
      notify(
        `Đã tạo user ${result.data.username} cho ${result.data.warehouseCodes.join(', ')}.`
      )
    } catch (error) {
      message.textContent = apiErrorMessage(
        error,
        'Không thể tạo tài khoản kho.'
      )
    } finally {
      saveButton.disabled = false
    }
  })
  document
  .querySelector('#resetWarehouseUserPassword')
  .addEventListener('click', async event => {
    const message = document.querySelector('#createUserMessage')
    const button = event.currentTarget
    const userId = document.querySelector('#existingWarehouseUser').value
    const password = document.querySelector('#resetUserPassword').value
    message.textContent = ''
    if (!userId) {
      message.textContent = 'Vui lòng chọn user cần cấp lại mật khẩu.'
      return
    }
    if (password.length < 8) {
      message.textContent = 'Mật khẩu mới cần có ít nhất 8 ký tự.'
      return
    }
    button.disabled = true
    try {
      const response = await fetch(apiUrl(`/api/admin/users/${encodeURIComponent(userId)}/reset-password`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const result = await readApiJson(response, 'cấp lại mật khẩu')
      if (!response.ok || !result.success)
        throw new Error(result.error || 'Không thể cấp lại mật khẩu.')
      document.querySelector('#resetUserPassword').value = ''
      notify(`Đã cấp lại mật khẩu cho user ${result.data.username}.`)
    } catch (error) {
      message.textContent = apiErrorMessage(error, 'Không thể cấp lại mật khẩu.')
    } finally {
      button.disabled = false
    }
  })

async function initializeUserAccess() {
  try {
    const response = await fetch(apiUrl('/api/auth/me'))
    const result = await readApiJson(response, 'xác thực tài khoản')
    if (!response.ok || !result.success)
      throw new Error(result.error || 'Phiên đăng nhập đã hết hạn.')
    currentUser = result.data
    await refreshNextVoucherNumber(documentType())
    const userLabel = document.querySelector('#currentUserLabel')
    userLabel.textContent = `Tài khoản: ${currentUser.username}`
    userLabel.hidden = false
    if (currentUser.role === 'admin') {
      document.querySelector('#userManagementBtn').hidden = false
      document.querySelector('#adminLoginHistoryBtn').hidden = false
      return
    }

    document.querySelector('#userManagementBtn').hidden = true
    document.querySelector('#adminLoginHistoryBtn').hidden = true
    applyWarehouseRestrictions()
  } catch {
    window.location.replace('/admin')
  }
}

function applyWarehouseRestrictions() {
  if (currentUser?.role !== 'warehouse') return
  const assignedCodes = currentUserWarehouseCodes()
  const allowed = new Set(assignedCodes.map(code => code.toLocaleUpperCase('vi')))
  const sites = userPermittedSites()
  const picker = document.querySelector('#warehousePicker')
  const isAllowedSite = siteCode => sites.some(
    site => site.siteCode.toLocaleUpperCase('vi') === String(siteCode || '').toLocaleUpperCase('vi')
  )
  for (const option of picker.options) {
    if (option.value) option.disabled = !isAllowedSite(option.value)
  }
  const preferredSite = sites.find(
    site => site.siteCode.toLocaleUpperCase('vi') === String(currentUser.warehouseCode || '').toLocaleUpperCase('vi')
  ) || sites[0]
  if (!isAllowedSite(picker.value)) picker.value = preferredSite?.siteCode || ''
  picker.disabled = sites.length <= 1
  const headerSite = warehouseSites.find(
    site => site.siteCode.toLocaleUpperCase('vi') === picker.value.toLocaleUpperCase('vi')
  )
  document.querySelector('#warehouseName').value =
    warehouseNames[picker.value] || headerSite?.siteCode || picker.value
  refreshLinkedWarehouseCells(true)
  const warehouseColumn = 6
  rows().forEach(row => {
    const cell = row.children[warehouseColumn]
    if (!cell) return
    const selectedStore = cell.querySelector('select')?.value || cell.textContent.trim()
    const availableStores = linkedStoresFor(picker.value)
    const initialStore = availableStores.includes(selectedStore)
      ? selectedStore
      : availableStores.length === 1
        ? availableStores[0]
        : ''
    configureLinkedWarehouseCell(cell, initialStore)
  })
  document
    .querySelectorAll('#stockReportForm select[name="warehouse"]')
    .forEach(select => {
      for (const option of select.options) {
        if (option.value) option.disabled = !isAllowedSite(option.value)
      }
      if (select.value && !isAllowedSite(select.value)) select.value = ''
      if (sites.length === 1) {
        select.value = sites[0].siteCode
        select.disabled = true
      } else {
        select.disabled = false
      }
    })
}
initializeUserAccess()
const changePasswordDialog = document.querySelector('#changePasswordDialog')
document.querySelector('#changePasswordBtn').addEventListener('click', () => {
  document.querySelector('#passwordMessage').textContent = ''
  changePasswordDialog.showModal()
})
document
  .querySelector('#closePasswordDialog')
  .addEventListener('click', () => changePasswordDialog.close())
document
  .querySelector('#cancelPasswordChange')
  .addEventListener('click', () => changePasswordDialog.close())
document
  .querySelector('#changePasswordForm')
  .addEventListener('submit', async event => {
    event.preventDefault()
    const message = document.querySelector('#passwordMessage')
    const newPassword = document.querySelector('#newPassword').value
    if (newPassword !== document.querySelector('#confirmPassword').value) {
      message.textContent = 'Hai mật khẩu mới chưa khớp.'
      return
    }
    const saveButton = document.querySelector('#savePasswordChange')
    saveButton.disabled = true
    message.textContent = ''
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: document.querySelector('#currentPassword').value,
          newPassword,
        }),
      })
      const result = await readApiJson(response, 'đổi mật khẩu')
      if (!response.ok || !result.success)
        throw new Error(result.error || 'Không thể đổi mật khẩu.')
      document.querySelector('#changePasswordForm').reset()
      changePasswordDialog.close()
      notify('Đã đổi mật khẩu và lưu vào database.')
    } catch (error) {
      message.textContent = apiErrorMessage(error, 'Không thể đổi mật khẩu.')
    } finally {
      saveButton.disabled = false
    }
  })
document.querySelector('#logoutBtn').addEventListener('click', async () => {
  try {
    await fetch('/api/auth/logout', { method: 'POST' })
  } finally {
    window.location.replace('/admin')
  }
})
loadDeliveryPeople()

document.addEventListener('keydown', event => {
  if (event.key === 'F1') {
    event.preventDefault()
    document.querySelector('#helpLink').click()
  }
  if (event.key === 'F5') {
    event.preventDefault()
    copyRow()
  }
  if (event.key === 'F6') {
    event.preventDefault()
    document.querySelector('#excelFileInput').click()
  }
  if (event.key === 'F8') {
    event.preventDefault()
    deleteCurrentRow()
  }
  if (event.key === 'F11') {
    event.preventDefault()
    const first = rows()[0]
    tableBody.replaceChildren(first)
    first
      .querySelectorAll('[contenteditable="true"]')
      .forEach(cell => (cell.textContent = ''))
    first.querySelector('.amount').textContent = ''
    recalculate()
  }
  if (
    event.key === 'Enter' &&
    event.target.matches('select[data-linked-warehouse]')
  ) {
    event.preventDefault()
    const editable = [
      ...event.target
        .closest('tr')
        .querySelectorAll('[contenteditable="true"]'),
    ]
    editable[0]?.focus()
  }
  if (
    event.key === 'Enter' &&
    event.target.matches('[contenteditable="true"]')
  ) {
    event.preventDefault()
    const cells = [
      ...event.target
        .closest('tr')
        .querySelectorAll('[contenteditable="true"]'),
    ]
    const next = cells[cells.indexOf(event.target) + 1]
    if (next) next.focus()
    else copyRow()
  }
})
// lịch sử đăng nhập
