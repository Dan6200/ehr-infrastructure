import { randomUUID } from 'crypto'
import { getAdminDb } from '#root/firebase/admin'
import { verifySession } from '#root/auth/server/definitions'
import { addNewResident } from '#root/actions/residents/add'
import { updateResident } from '#root/actions/residents/update'
import { getResidentData } from '#root/actions/residents/get'

jest.mock('#root/auth/server/definitions', () => ({ verifySession: jest.fn() }))

it('preserves resident fields and wrapped keys through a partial update using real KMS', async () => {
  if (
    process.env.KMS_SMOKE_DATABASE !== process.env.NEXT_PUBLIC_DATABASE_ID ||
    !process.env.KMS_SMOKE_DATABASE ||
    process.env.FIRESTORE_EMULATOR_HOST ||
    process.env.CRYPTO_MODE === 'plaintext'
  ) {
    throw new Error(
      'Set KMS_SMOKE_DATABASE to the staging database ID; emulators/plaintext are forbidden',
    )
  }
  for (const name of [
    'KEK_GENERAL_PATH',
    'KEK_CONTACT_PATH',
    'KEK_CLINICAL_PATH',
    'KEK_FINANCIAL_PATH',
  ]) {
    if (!process.env[name]?.startsWith('projects/'))
      throw new Error('Missing real KMS key path: ' + name)
  }
  const provider = 'kms-smoke-' + randomUUID()
  ;(verifySession as jest.Mock).mockResolvedValue({
    provider_id: provider,
    uid: 'kms-smoke',
    roles: ['ADMIN'],
  })
  const db = await getAdminDb()
  const root = db.doc('providers/' + provider)
  const input = {
    facility_id: 'smoke',
    room_no: '101',
    avatar_url: 'https://example.com/test.png',
    dob: '1950-01-01',
    pcp: 'Test PCP',
    resident_name: 'Synthetic smoke resident',
  }
  try {
    await root
      .collection('facilities')
      .doc('smoke')
      .set({ address: 'Synthetic address' })
    expect((await addNewResident(input)).success).toBe(true)
    const [doc] = (await root.collection('residents').get()).docs
    const before = doc.data()
    expect((await updateResident({ room_no: '102' }, doc.id)).success).toBe(
      true,
    )
    const after = (await doc.ref.get()).data()!
    for (const group of ['general', 'contact', 'clinical', 'financial']) {
      expect(after['encrypted_dek_' + group]).toBe(
        before['encrypted_dek_' + group],
      )
    }
    const resident = await getResidentData(doc.id)
    expect(resident.room_no).toBe('102')
    for (const field of [
      'resident_name',
      'dob',
      'pcp',
      'avatar_url',
      'facility_id',
    ] as const) {
      expect(resident[field]).toBe(input[field])
    }
  } finally {
    await db.recursiveDelete(root)
  }
}, 120000)
