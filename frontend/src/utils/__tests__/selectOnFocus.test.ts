import { describe, it, expect } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mount } from '@vue/test-utils'
import naive, { NInputNumber } from 'naive-ui'
import { selectOnFocus } from '../selectOnFocus'

// The quantity steppers on product cards / in the cart are `n-input-number`s
// wired as `<n-input-number @focus="selectOnFocus" />`. The contract that
// matters is end-to-end: focusing the field a stepper already put a number in
// must leave the whole value selected, so the next keystroke REPLACES it
// (type "5" over a 12 → 5) instead of appending (→ 125).
//
// Worth testing through a real n-input-number rather than a bare <input>:
// naive-ui rebuilds the event wiring twice on the way down (InputNumber →
// Input → the DOM node) and *overwrites* an `onFocus` passed through
// `input-props`, so "the handler is correct" says nothing about whether it
// runs. Two of the three assertions below only hold because the handler is
// wired to the component's `@focus` instead.

function mountStepper(initial: number) {
    const Host = defineComponent({
        setup() {
            const valor = ref<number | null>(initial)
            return () => h(NInputNumber, {
                value: valor.value,
                min: 0,
                max: 99,
                showButton: true,
                buttonPlacement: 'both',
                onFocus: selectOnFocus,
                'onUpdate:value': (v: number | null) => { valor.value = v },
            })
        },
    })
    return mount(Host, { global: { plugins: [naive] }, attachTo: document.body })
}

describe('selectOnFocus on a quantity stepper', () => {
    it('selects the whole value when the field is focused', async () => {
        const wrapper = mountStepper(12)
        const input = wrapper.find('input').element as HTMLInputElement
        expect(input.value).toBe('12')

        await wrapper.find('input').trigger('focus')

        expect(input.selectionStart).toBe(0)
        expect(input.selectionEnd).toBe(2)
        wrapper.unmount()
    })

    it('still selects after the +/- buttons changed the value', async () => {
        // The reported flow: tap "+" a few times, then type an absolute
        // quantity. naive-ui renders the buttons `focusable: false`, so the
        // field is *not* focused during the taps and the later tap on the
        // field is a genuine focus — this guards that assumption.
        const wrapper = mountStepper(0)
        const buttons = wrapper.findAll('button')
        const add = buttons[buttons.length - 1]!
        await add.trigger('click')
        await add.trigger('click')

        const input = wrapper.find('input').element as HTMLInputElement
        expect(input.value).toBe('2')
        expect(document.activeElement).not.toBe(input)

        await wrapper.find('input').trigger('focus')

        expect(input.selectionStart).toBe(0)
        expect(input.selectionEnd).toBe(1)
        wrapper.unmount()
    })

    it('is a no-op on a focus event with no selectable target', () => {
        expect(() => selectOnFocus({ target: null } as unknown as FocusEvent)).not.toThrow()
        expect(() => selectOnFocus({ target: document.createElement('div') } as unknown as FocusEvent)).not.toThrow()
    })

    // ── the phone case ───────────────────────────────────────────────────────
    // Tapping a field focuses it and *then* drops the caret where the finger
    // landed, wiping the selection made on focus. These cover the fallback
    // that makes the first keystroke replace anyway. The collapsed caret is
    // set explicitly after focus to stand in for that gesture.
    function typeChar(input: HTMLInputElement, char: string): boolean {
        return input.dispatchEvent(new InputEvent('beforeinput', {
            bubbles: true,
            cancelable: true,
            inputType: 'insertText',
            data: char,
        }))
    }

    it('replaces the value when the first keystroke lands on a collapsed caret', async () => {
        const wrapper = mountStepper(12)
        const input = wrapper.find('input').element as HTMLInputElement
        await wrapper.find('input').trigger('focus')
        input.setSelectionRange(2, 2)

        const notCancelled = typeChar(input, '5')

        // The handler took over: it cancelled the browser's insertion (which
        // would have produced "125") and wrote the replacement itself.
        expect(notCancelled).toBe(false)
        expect(input.value).toBe('5')
        await wrapper.vm.$nextTick()
        expect(wrapper.findComponent(NInputNumber).props('value')).toBe(5)
        wrapper.unmount()
    })

    it('only replaces on the first keystroke, so multi-digit entry works', async () => {
        const wrapper = mountStepper(12)
        const input = wrapper.find('input').element as HTMLInputElement
        await wrapper.find('input').trigger('focus')
        input.setSelectionRange(2, 2)

        typeChar(input, '2')
        expect(input.value).toBe('2')
        await wrapper.vm.$nextTick()

        // Second character is left entirely to the browser — appended, not
        // replaced, so the user ends up with 25 rather than 5.
        input.setSelectionRange(1, 1)
        expect(typeChar(input, '5')).toBe(true)
        expect(input.value).toBe('2')
        wrapper.unmount()
    })

    it('leaves a selection the user made themselves to the browser', async () => {
        const wrapper = mountStepper(12)
        const input = wrapper.find('input').element as HTMLInputElement
        await wrapper.find('input').trigger('focus')
        input.setSelectionRange(0, 2)

        // Selection is a real range — the browser's own replace-selection
        // behaviour is already right, so the handler must not intervene.
        expect(typeChar(input, '5')).toBe(true)
        wrapper.unmount()
    })

    it('stops intervening once the field is blurred', async () => {
        const wrapper = mountStepper(12)
        const input = wrapper.find('input').element as HTMLInputElement
        await wrapper.find('input').trigger('focus')
        await wrapper.find('input').trigger('blur')
        input.setSelectionRange(2, 2)

        expect(typeChar(input, '5')).toBe(true)
        expect(input.value).toBe('12')
        wrapper.unmount()
    })
})
