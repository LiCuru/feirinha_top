// Como Finanças escreve dinheiro e datas.

const brlFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export function brl(n: number): string { return brlFmt.format(Number(n) || 0) }
/** Timestamp real (created_at) → "dd/mm/aa hh:mm" no fuso local. */
export function fmtDateTime(d: string): string {
    return new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
}
export function fmtDate(d: string): string {
    // Calendar dates (@db.Date) arrive as "YYYY-MM-DD" or UTC midnight
    // ("…T00:00:00.000Z"); new Date(d) would shift them to the previous day
    // in UTC-3, so read the day straight from the string via dateMs. Real
    // timestamps (pedido/frete) keep the local-time conversion.
    const calendarOnly = /^\d{4}-\d{2}-\d{2}(T00:00:00(\.000)?Z)?$/.test(d)
    return (calendarOnly ? new Date(dateMs(d)) : new Date(d))
        .toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
}
// ISO date string → epoch ms of that DAY in local time. Date.parse would read
// "YYYY-MM-DD..." as UTC midnight, which shows the previous day in UTC-3.
export function dateMs(d: string): number {
    const [y = 0, m = 1, day = 1] = d.slice(0, 10).split('-').map(Number)
    return new Date(y, m - 1, day).getTime()
}
