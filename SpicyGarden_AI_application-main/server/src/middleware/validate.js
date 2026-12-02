export const validate = (schema, options = {}) => {
  return (req, res, next) => {
    const sources = {
      body: req.body,
      params: req.params,
      query: req.query,
    };

    const sourceKeys = options.body || options.params || options.query
      ? Object.keys(sources).filter((key) => options[key])
      : ['body'];

    const dataToValidate = {};
    for (const key of sourceKeys) {
      dataToValidate[key] = sources[key];
    }

    const result = schema.safeParse(dataToValidate);

    if (!result.success) {
      const errors = result.error.flatten().fieldErrors;
      return res.status(400).json({ error: 'Validation failed', details: errors });
    }

    for (const key of sourceKeys) {
      req[key] = result.data[key];
    }

    next();
  };
};
