import assert from 'node:assert/strict';
import test from 'node:test';
import { canAccessClient } from './client-access.ts';

test('super admin can open any client workspace', () => {
  assert.equal(canAccessClient({ isSuperAdmin: true, userId: 'a', assignedManagerId: 'b', isMember: false }), true);
});

test('an assigned manager can open that client only', () => {
  assert.equal(canAccessClient({ isSuperAdmin: false, userId: 'manager', assignedManagerId: 'manager', isMember: false }), true);
  assert.equal(canAccessClient({ isSuperAdmin: false, userId: 'other', assignedManagerId: 'manager', isMember: false }), false);
});

test('a client member can open the assigned workspace', () => {
  assert.equal(canAccessClient({ isSuperAdmin: false, userId: 'user', assignedManagerId: null, isMember: true }), true);
  assert.equal(canAccessClient({ isSuperAdmin: false, userId: 'user', assignedManagerId: null, isMember: false }), false);
});
