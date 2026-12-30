import { generate } from './sites/generate.mjs';
import { resolveAccount } from './sites/account.mjs';
import { parseArgs } from 'node:util';
import { blank, address, validate } from '../studio/model.mjs';
import { save, load, build, deploy, list } from './sites/build.mjs';
const {
  values: v,
  positionals: [cmd, name, ...rest],
} = parseArgs({
  allowPositionals: true,
  options: {
    description: { type: 'string' },
    slug: { type: 'string' },
    domain: { type: 'string' },
    garden: { type: 'string' },
    account: { type: 'string' },
    publish: { type: 'boolean' },
    generate: { type: 'string' },
  },
});
try {
  if (rest.length) throw Error('Quote the site title.');
  if (cmd === 'new' && name) {
    if (v.garden && v.domain) throw Error('Choose either a garden or a domain.');
    let s = blank(name, v.description);
    if (v.slug) s.slug = v.slug;
    if (v.domain) Object.assign(s, { target: 'domain', domain: v.domain });
    if (v.garden) Object.assign(s, { target: 'garden', namespace: v.garden });
    if (v.account) s.account = v.account;
    if (v.generate && v.publish)
      throw Error('Review generated drafts before publishing. Run publish separately.');
    if (v.generate) {
      if ((await list()).some((item) => item.slug === s.slug)) throw Error('That slug already exists.');
      s = await generate(s, v.generate);
    }
    validate(s, v.publish);
    await save(s);
    console.log('Created sites/' + s.slug + '.json');
    if (v.publish) console.log(await deploy(s, false));
    else
      console.log(
        'Built',
        await build(s),
        '\nEdit in npm run studio or publish with npm run site -- publish ' + s.slug,
      );
  } else if (cmd === 'account') {
    const subdomain = name ?? 'appgardn';
    await resolveAccount(subdomain);
    console.log('Verified access to ' + subdomain + '.workers.dev. No changes made.');
  } else if (cmd === 'list') {
    for (const s of await list()) console.log(s.slug, s.error ?? address(s).url);
  } else if (cmd === 'build') {
    for (const s of name ? [await load(name)] : await list()) {
      if (s.error) throw Error(s.slug + ' ' + s.error);
      console.log(await build(s));
    }
  } else if (['check', 'publish'].includes(cmd) && name) {
    const s = await load(name);
    console.log((cmd === 'publish' ? 'Publishing ' : 'Checking ') + address(s).url);
    console.log(await deploy(s, cmd === 'check'));
  } else
    throw Error(
      'npm run site -- new "Site name" [--description "Intro"] [--domain host | --garden sk] [--account subdomain] [--publish]\nOr use list, build [slug], check <slug>, publish <slug>.',
    );
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
