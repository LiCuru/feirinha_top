import type { ObjectDirective } from 'vue'

/**
 * Directive for `n-input-number` quantity steppers: tapping + or − changes the
 * value WITHOUT focusing the field, so a phone does not raise the number pad
 * for what was only a button press. The pad comes up when the number itself
 * is tapped — that still focuses the field as usual.
 *
 * Why it is needed: naive-ui's input-number hangs a `mousedown` handler on the
 * input's root that calls `activate()` (focus) for ANY press inside it,
 * buttons included. The buttons live in the input's prefix/suffix slots, so a
 * listener on those two wrappers sits exactly between the button (whose own
 * `mousedown` arms hold-to-repeat and must keep running) and the root handler
 * (which must not). `preventDefault` keeps the press from moving focus at
 * all: a field that is already focused stays focused, an unfocused one stays
 * unfocused.
 */
const SIDES = '.n-input__prefix, .n-input__suffix'

function swallow(e: Event): void {
    e.preventDefault()
    e.stopPropagation()
}

export const vStepperButtonsNoFocus: ObjectDirective<HTMLElement> = {
    mounted(el) {
        el.querySelectorAll(SIDES).forEach((side) => side.addEventListener('mousedown', swallow))
    },
    beforeUnmount(el) {
        el.querySelectorAll(SIDES).forEach((side) => side.removeEventListener('mousedown', swallow))
    },
}
