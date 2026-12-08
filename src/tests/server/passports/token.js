// SPDX-FileCopyrightText: 2026 SAP SE or an SAP affiliate company and CLA-assistant contributors
//
// SPDX-License-Identifier: Apache-2.0

/*global describe, it, beforeEach, afterEach*/

const assert = require('assert')
const sinon = require('sinon')
const passport = require('passport')

global.config = global.config || require('../../../server/src/config')

const User = require('../../../server/src/documents/user').User
const github = require('../../../server/src/services/github')

describe('passports:token', () => {
    let verify

    beforeEach(() => {
        // Capture the verify callback the module registers, without touching passport.
        sinon.stub(passport, 'use').callsFake((strategy) => {
            verify = strategy._verify
        })
        delete require.cache[require.resolve('../../../server/src/passports/token')]
        require('../../../server/src/passports/token')

        sinon.stub(github, 'call').resolves({ data: { id: 1, login: 'admin_user' } })
        sinon.stub(User, 'findOne').resolves({ uuid: 1, name: 'admin_user', token: 'ghu_stored_token' })
    })

    afterEach(() => {
        passport.use.restore()
        github.call.restore()
        User.findOne.restore()
    })

    function run(token) {
        return new Promise((resolve) => verify(token, (err, user) => resolve({ err, user })))
    }

    it('should identify the caller with the token of the request', async () => {
        const { err, user } = await run('github_pat_request_token')

        assert.ifError(err)
        sinon.assert.calledWithMatch(github.call, { obj: 'users', fun: 'getAuthenticated', token: 'github_pat_request_token' })
        assert.equal(user.login, 'admin_user')
        assert.equal(user.requestToken, 'github_pat_request_token')
        assert.equal(user.token, 'ghu_stored_token')
    })

    it('should not check the stored token with the OAuth app', async () => {
        await run('github_pat_request_token')

        sinon.assert.neverCalledWithMatch(github.call, { obj: 'apps', fun: 'checkToken' })
    })

    it('should fail for a user unknown to CLA assistant', async () => {
        User.findOne.resolves(null)

        const { err, user } = await run('github_pat_request_token')

        assert(err)
        assert(!user)
    })

    it('should fail when GitHub does not know the token', async () => {
        github.call.rejects(Object.assign(new Error('Bad credentials'), { status: 401 }))

        const { err, user } = await run('invalid')

        assert(err)
        assert(!user)
    })
})
