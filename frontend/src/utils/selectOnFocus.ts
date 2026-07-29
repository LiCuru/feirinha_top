/**
 * Focus handler for quantity steppers: the first character typed after the
 * field is focused REPLACES the value instead of being appended to it.
 *
 * The steppers are pre-filled — by the +/- buttons, or by a cart line that
 * already holds two packs. Typing "5" into a field showing "1" has to mean
 * five, not fifteen, otherwise entering an absolute quantity from the phone
 * keypad is impossible without clearing the field digit by digit first.
 *
 * Two mechanisms, because on a phone neither is sufficient alone:
 *
 *  1. `select()` on focus. Enough for a keyboard/desktop focus, and it gives
 *     the user the visual "this is all going away" cue. But a *tap* focuses
 *     the field and then places the caret when the finger lifts, which
 *     collapses the selection we just made — so on the surface this is used
 *     on most, it is exactly the case that fails.
 *  2. A one-shot `beforeinput` guard. If the first insertion after focus
 *     arrives with a collapsed caret (i.e. mechanism 1 was undone), we
 *     perform the replacement ourselves and hand naive-ui a synthetic
 *     `input` event. `beforeinput` is the reliable hook here: unlike
 *     `keydown` it fires for soft-keyboard input on Android, where key
 *     events are routinely reported as `Unidentified`/229.
 *
 * Only the *first* keystroke replaces — after that the field behaves
 * normally, so typing "12" gives 12 rather than 2. A range the user selected
 * themselves is left alone, and so is a first keystroke that isn't text
 * insertion (backspace, paste), which the browser handles correctly already.
 *
 * Wire it to `n-input-number`'s `@focus` (NOT via `input-props`: naive-ui
 * overwrites `onFocus` when it merges those onto the inner `<input>`, so the
 * handler would silently never run).
 */
export function selectOnFocus(e: FocusEvent): void {
    const el = e.target as HTMLInputElement | null
    if (!el || typeof el.select !== 'function') return

    el.select()

    // Cleared by the first input of any kind, so this only ever affects the
    // keystroke that immediately follows the focus.
    let pristine = true

    function onBeforeInput(ev: Event): void {
        if (!pristine) return
        pristine = false
        const input = ev as InputEvent
        if (input.inputType !== 'insertText' || input.data == null) return
        // A real selection means `select()` survived (or the user dragged one
        // out); the browser already replaces it on its own.
        if (el!.selectionStart !== el!.selectionEnd) return
        ev.preventDefault()
        el!.value = input.data
        el!.setSelectionRange(el!.value.length, el!.value.length)
        // naive-ui reads the new value off `event.target`, so this is what
        // makes the replacement reach the component's `update:value`.
        el!.dispatchEvent(new InputEvent('input', {
            bubbles: true,
            inputType: 'insertText',
            data: input.data,
        }))
    }

    function onBlur(): void {
        el!.removeEventListener('beforeinput', onBeforeInput)
        el!.removeEventListener('blur', onBlur)
    }

    el.addEventListener('beforeinput', onBeforeInput)
    el.addEventListener('blur', onBlur)

    // Re-assert the selection once the tap has settled — on the browsers where
    // this does win, the user sees the value highlighted and mechanism 2 never
    // has to fire.
    requestAnimationFrame(() => {
        if (document.activeElement === el) el.select()
    })
}
