import { expect, test } from 'vitest'
import { NOMBRE_APP, tituloDe } from './marca'

test('el nombre de la app', () => expect(NOMBRE_APP).toBe('CantaCenit'))
test('título de pestaña', () => expect(tituloDe('Misas')).toBe('Misas · CantaCenit'))
