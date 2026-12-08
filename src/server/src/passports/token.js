// SPDX-FileCopyrightText: 2022 SAP SE or an SAP affiliate company and CLA-assistant contributors
//
// SPDX-License-Identifier: Apache-2.0

const github = require('../services/github')
const passport = require('passport')
const Strategy = require('passport-accesstoken').Strategy
const merge = require('merge')
const User = require('mongoose').model('User')

function getGHUser(accessToken) {
    const args = {
        obj: 'users',
        fun: 'getAuthenticated',
        token: accessToken
    }

    return github.call(args)
}

// Authenticates calls to the admin-only API made with a token in the request, such as
// a personal access token. The token identifies the caller, and the caller's permission
// on the requested repository or organization is then checked with GitHub using this
// same token (see authenticateForAdminOnlyApi). The OAuth scopes of the token stored at
// the user's last login are not checked any more: since the login moved to the GitHub
// App, that token is a GitHub App user token, which has no OAuth scopes, cannot be checked
// with the OAuth app's credentials and expires, so such calls failed for those users.
passport.use(new Strategy(
    async (token, done) => {
        try {
            const res = await getGHUser(token)
            if (!res || !res.data) {
                throw new Error('Could not find GitHub user for given token')
            }
            const dbUser = await User.findOne({ uuid: res.data.id, name: res.data.login })
            if (!dbUser) {
                throw new Error(`Could not find user ${res.data.login} in the database`)
            }

            done(null, merge(res.data, {
                token: dbUser.token,
                requestToken: token
            }))
        } catch (error) {
            done(error)
        }
    }
))
