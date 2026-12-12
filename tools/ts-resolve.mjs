export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (err) {
    const relative = specifier.startsWith('./') || specifier.startsWith('../');
    if (relative && !/\.[cm]?[jt]s(on)?$/.test(specifier)) return next(`${specifier}.ts`, context);
    throw err;
  }
}
