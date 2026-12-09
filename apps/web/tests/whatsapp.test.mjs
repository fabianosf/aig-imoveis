import test from 'node:test'
import assert from 'node:assert/strict'
import { whatsappUrl } from '../src/admin/whatsapp.ts'
test('normaliza telefones brasileiros sem duplicar DDI', () => {
  assert.equal(whatsappUrl('(22) 99999-1234'), 'https://wa.me/5522999991234')
  assert.equal(whatsappUrl('5522999991234'), 'https://wa.me/5522999991234')
  assert.equal(whatsappUrl('(55) 99999-1234'), 'https://wa.me/5555999991234')
})
test('aceita DDI explícito e rejeita números incompletos', () => {
  assert.equal(whatsappUrl('+351 912 345 678'), 'https://wa.me/351912345678')
  assert.equal(whatsappUrl('123'), undefined)
  assert.equal(whatsappUrl(null), undefined)
})
