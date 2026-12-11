export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND' && /^\.\.?\//.test(specifier)) {
      for (const ext of ['.js', '.jsx']) {
        try { return await nextResolve(specifier + ext, context); } catch { /* try next */ }
      }
    }
    throw error;
  }
}
