// IDs like PT-000001 come from a count. If two requests get the same number at the
// same moment, MongoDB rejects the second one (duplicate key). We retry so it
// takes the next free number instead of returning a 500 error.
export const isDuplicateOn = (err, field) =>
  err && err.code === 11000 && (!err.keyPattern || err.keyPattern[field]);

export const createWithRetry = async (Model, idField, data, tries = 6) => {
  for (let i = 0; i < tries; i += 1) {
    try {
      return await Model.create(data);
    } catch (err) {
      if (!isDuplicateOn(err, idField) || i === tries - 1) throw err;
    }
  }
  return undefined;
};
