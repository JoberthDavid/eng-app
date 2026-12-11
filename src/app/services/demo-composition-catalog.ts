import { CompositionCatalogItem } from '../models/budget.model';

/*
 * Catálogo de composições de demonstração usado pelo formulário
 * "Adicionar composição" do orçamento, até a busca no catálogo
 * SICRO do pricebook-engine substituir esta lista.
 */
export const DEMO_COMPOSITION_CATALOG: readonly CompositionCatalogItem[] = [
  {
    code: 'COMP-001',
    description: 'Composição X',
    referenceDate: '01/01/2023',
    referenceBaseDate: '01/01/2023',
    factor: 1,
    unitCost: 'R$ 125,40',
    totalCost: 'R$ 125,40',

    auxiliaryCompositions: [],

    fixedTimeCompositions: [],

    inputs: []
  },

  {
    code: 'COMP-AUX-001',
    description: 'Composição X',
    referenceDate: '01/01/2023',
    referenceBaseDate: '01/01/2023',
    factor: 1,
    unitCost: 'R$ 42,50',
    totalCost: 'R$ 42,50',

    auxiliaryCompositions: [
      {
        code: 'COMP-AUX-002',
        description: 'Composição auxiliar nível 2',
        unit: 'un',
        quantity: 2
      }
    ],

    fixedTimeCompositions: [],

    inputs: [
      {
        id: 11,
        inputGroup: 'MO',
        genericItem: 'MO-002',
        genericDescription: 'Operador de demonstração',
        unit: 'h',
        inputQuantity: 1.5,
        inputUse: 1,
        proprietaryItem: null
      },
      {
        id: 12,
        inputGroup: 'MA',
        genericItem: 'MA-002',
        genericDescription: 'Material auxiliar nível 1',
        unit: 'kg',
        inputQuantity: 5,
        inputUse: 1,
        proprietaryItem: null
      }
    ]
  },

  {
    code: 'COMP-AUX-002',
    description: 'Composição X',
    referenceDate: '01/01/2023',
    referenceBaseDate: '01/01/2023',
    factor: 1,
    unitCost: 'R$ 18,75',
    totalCost: 'R$ 18,75',

    auxiliaryCompositions: [
      {
        code: 'COMP-AUX-003',
        description: 'Composição auxiliar nível 3',
        unit: 'un',
        quantity: 1
      }
    ],

    fixedTimeCompositions: [],

    inputs: [
      {
        id: 21,
        inputGroup: 'MA',
        genericItem: 'MA-003',
        genericDescription: 'Material auxiliar nível 2',
        unit: 'm',
        inputQuantity: 8,
        inputUse: 1,
        proprietaryItem: null
      }
    ]
  },

  {
    code: 'COMP-AUX-003',
    description: 'Composição X',
    referenceDate: '01/01/2023',
    referenceBaseDate: '01/01/2023',
    factor: 1,
    unitCost: 'R$ 31,20',
    totalCost: 'R$ 31,20',

    auxiliaryCompositions: [
      {
        code: 'COMP-AUX-004',
        description: 'Composição auxiliar nível 4',
        unit: 'un',
        quantity: 1
      }
    ],

    fixedTimeCompositions: [],

    inputs: [
      {
        id: 31,
        inputGroup: 'EQ',
        genericItem: 'EQ-003',
        genericDescription: 'Equipamento auxiliar nível 3',
        unit: 'h',
        inputQuantity: 0.8,
        inputUse: 1,
        proprietaryItem: null
      },
      {
        id: 32,
        inputGroup: 'MA',
        genericItem: 'MA-004',
        genericDescription: 'Material auxiliar nível 3',
        unit: 'kg',
        inputQuantity: 4,
        inputUse: 1,
        proprietaryItem: null
      }
    ]
  },

  {
    code: 'COMP-AUX-004',
    description: 'Composição X',
    referenceDate: '01/01/2023',
    referenceBaseDate: '01/01/2023',
    factor: 1,
    unitCost: 'R$ 12,80',
    totalCost: 'R$ 12,80',

    auxiliaryCompositions: [],

    fixedTimeCompositions: [],

    inputs: [
      {
        id: 41,
        inputGroup: 'MO',
        genericItem: 'MO-004',
        genericDescription: 'Mão de obra auxiliar nível 4',
        unit: 'h',
        inputQuantity: 0.75,
        inputUse: 1,
        proprietaryItem: null
      }
    ]
  },

  {
    code: 'COMP-TF-001',
    description: 'Composição X',
    referenceDate: '01/01/2023',
    referenceBaseDate: '01/01/2023',
    factor: 1,
    unitCost: 'R$ 15,00',
    totalCost: 'R$ 15,00',

    auxiliaryCompositions: [],

    fixedTimeCompositions: [
      {
        code: 'COMP-TF-002',
        description: 'Tempo fixo nível 2',
        unit: 'h',
        quantity: 1
      }
    ],

    inputs: [
      {
        id: 51,
        inputGroup: 'EQ',
        genericItem: 'EQ-TF-001',
        genericDescription: 'Equipamento associado ao tempo fixo',
        unit: 'h',
        inputQuantity: 1,
        inputUse: 1,
        proprietaryItem: null
      }
    ]
  },

  {
    code: 'COMP-TF-002',
    description: 'Composição X',
    referenceDate: '01/01/2023',
    referenceBaseDate: '01/01/2023',
    factor: 1,
    unitCost: 'R$ 7,50',
    totalCost: 'R$ 7,50',

    auxiliaryCompositions: [],

    fixedTimeCompositions: [],

    inputs: []
  }
];
