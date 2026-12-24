import { describe, expect, it } from 'vitest'
import { phraseRows } from '../../scripts/dictionary/lib/phrase'
import { parsePolimorfText } from '../../scripts/dictionary/lib/polimorf'

const rows = parsePolimorfText(
  [
    'dowód\tdowód\tsubst:sg:nom.acc:m3',
    'dowodu\tdowód\tsubst:sg:gen:m3',
    'dowodem\tdowód\tsubst:sg:inst:m3',
    'dowodzie\tdowód\tsubst:sg:loc.voc:m3',
    'dowody\tdowód\tsubst:pl:nom.acc.voc:m3',
    'osobisty\tosobisty\tadj:sg:nom.voc:m1.m2.m3:pos',
    'osobisty\tosobisty\tadj:sg:acc:m3:pos',
    'osobistego\tosobisty\tadj:sg:gen:m1.m2.m3.n1.n2:pos',
    'osobistym\tosobisty\tadj:sg:inst.loc:m1.m2.m3.n1.n2:pos',
    'osobiste\tosobisty\tadj:pl:nom.acc.voc:m2.m3.f.n1.n2.p2.p3:pos',
    'umowa\tumowa\tsubst:sg:nom:f',
    'umowę\tumowa\tsubst:sg:acc:f',
    'umowie\tumowa\tsubst:sg:dat.loc:f',
    'najmu\tnajem\tsubst:sg:gen:m3',
    'boże\tboży\tadj:sg:nom.acc.voc:n1.n2:pos',
    'boże\tbóg\tsubst:sg:voc:m1',
    'bożego\tboży\tadj:sg:gen:m1.m2.m3.n1.n2:pos',
    'narodzenie\tnarodzenie\tsubst:sg:nom.acc.voc:n2',
    'narodzenia\tnarodzenie\tsubst:sg:gen:n2',
    'rozbój\trozbój\tsubst:sg:nom.acc:m3',
    'rozboju\trozbój\tsubst:sg:gen:m3',
    'biały\tbiały\tadj:sg:nom.voc:m1.m2.m3:pos',
    'biały\tbiały\tadj:sg:acc:m3:pos',
    'kotlet\tkotlet\tsubst:sg:nom.acc:m3',
    'kotleta\tkotlet\tsubst:sg:gen:m3',
    'mielony\tmielić\tppas:sg:nom.voc:m1.m2.m3:imperf:aff',
    'mielony\tmielony\tadj:sg:nom.acc.voc:m1.m2.m3:pos',
    'mielonego\tmielony\tadj:sg:gen:m1.m2.m3.n1.n2:pos',
    'mielonego\tmielić\tppas:sg:gen:m1.m2.m3.n1.n2:imperf:aff',
    'mielący\tmielić\tpact:sg:nom.acc.voc:m1.m2.m3:imperf:aff',
    'mielącego\tmielić\tpact:sg:gen:m1.m2.m3.n1.n2:imperf:aff',
  ].join('\n'),
)

const forms = (lemma: string) =>
  Object.fromEntries(phraseRows(lemma, rows).map((r) => [r.tag, r.form]))

describe('phraseRows', () => {
  it('declines the head noun and the adjective that agrees with it', () => {
    expect(forms('dowód osobisty')).toMatchObject({
      'subst:sg:nom:m3': 'dowód osobisty',
      'subst:sg:gen:m3': 'dowodu osobistego',
      'subst:sg:inst:m3': 'dowodem osobistym',
      'subst:sg:loc:m3': 'dowodzie osobistym',
      'subst:pl:nom:m3': 'dowody osobiste',
    })
  })

  it('leaves a genitive complement as written', () => {
    expect(forms('umowa najmu')).toEqual({
      'subst:sg:nom:f': 'umowa najmu',
      'subst:sg:acc:f': 'umowę najmu',
      'subst:sg:dat:f': 'umowie najmu',
      'subst:sg:loc:f': 'umowie najmu',
    })
  })

  it('declines an adjective before the head and keeps capitals', () => {
    expect(forms('Boże Narodzenie')).toMatchObject({
      'subst:sg:nom:n2': 'Boże Narodzenie',
      'subst:sg:gen:n2': 'Bożego Narodzenia',
    })
  })

  it('stops agreement at a preposition', () => {
    expect(forms('rozbój w biały dzień')).toMatchObject({
      'subst:sg:gen:m3': 'rozboju w biały dzień',
    })
  })

  it('prefers the adjective reading of an agreeing word over a participle', () => {
    expect(forms('kotlet mielony')).toEqual({
      'subst:sg:nom:m3': 'kotlet mielony',
      'subst:sg:acc:m3': 'kotlet mielony',
      'subst:sg:gen:m3': 'kotleta mielonego',
    })
  })

  it('leaves out the vocative', () => {
    expect(phraseRows('dowód osobisty', rows).some((r) => r.tag.includes(':voc:'))).toBe(false)
  })

  it('returns nothing for a single word or a phrase without a noun', () => {
    expect(phraseRows('dowód', rows)).toEqual([])
    expect(phraseRows('w ogóle', rows)).toEqual([])
  })

  it('returns nothing when an agreeing word lacks a form for a cell', () => {
    const partial = rows.filter((r) => r.form !== 'osobistego')
    expect(phraseRows('dowód osobisty', partial)).toEqual([])
  })
})
