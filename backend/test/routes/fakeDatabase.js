import mongoose from "mongoose";

const same = (stored, wanted) =>
    (wanted == null ? stored == null : stored != null && String(stored.valueOf()) === String(wanted.valueOf()));

const COMPARISONS = {
    $eq: same,
    $ne: (stored, wanted) => !same(stored, wanted),
    $gt: (stored, wanted) => stored != null && stored > wanted,
    $lt: (stored, wanted) => stored != null && stored < wanted,
    $in: (stored, wanted) => wanted.some(one => same(stored, one)),
};

function fieldMatches(stored, wanted) {
    if (wanted?.constructor !== Object) return same(stored, wanted);
    return Object.entries(wanted).every(([operator, value]) => {
        if (!COMPARISONS[operator]) throw new Error(`The fake database does not know ${operator}`);
        return COMPARISONS[operator](stored, value);
    });
}

const matches = (row, filter = {}) => Object.entries(filter).every(([key, wanted]) => {
    if (key === "$or") return wanted.some(one => matches(row, one));
    if (key.startsWith("$")) throw new Error(`The fake database does not know ${key}`);
    return fieldMatches(row[key], wanted);
});

function change(row, update) {
    for (const [operator, fields] of Object.entries(update)) {
        if (operator === "$set") Object.assign(row, fields);
        else if (operator === "$unset") for (const key of Object.keys(fields)) delete row[key];
        else if (operator !== "$setOnInsert") throw new Error(`The fake database does not know ${operator}`);
    }
}

//Stands in for MongoDB under mongoose, so models, queries and casting all run for real
export function installFakeDatabase() {
    const tables = new Map();
    const rowsOf = ({ name }) => {
        if (!tables.has(name)) tables.set(name, []);
        return tables.get(name);
    };
    const remove = (collection, filter, limit) => {
        const gone = rowsOf(collection).filter(row => matches(row, filter)).slice(0, limit);
        tables.set(collection.name, rowsOf(collection).filter(row => !gone.includes(row)));
        return { acknowledged: true, deletedCount: gone.length };
    };
    const update = (collection, filter, changes, limit) => {
        const found = rowsOf(collection).filter(row => matches(row, filter)).slice(0, limit);
        for (const row of found) change(row, changes);
        return { acknowledged: true, matchedCount: found.length, modifiedCount: found.length };
    };

    Object.assign(mongoose.Collection.prototype, {
        async createIndex() {},
        async insertOne(row) {
            rowsOf(this).push({ ...row });
            return { acknowledged: true, insertedId: row._id };
        },
        async findOne(filter) {
            const row = rowsOf(this).find(one => matches(one, filter));
            return row ? { ...row } : null;
        },
        find(filter) {
            const found = rowsOf(this).filter(row => matches(row, filter)).map(row => ({ ...row }));
            return { toArray: async () => found };
        },
        async findOneAndUpdate(filter, changes, options) {
            const row = rowsOf(this).find(one => matches(one, filter));
            if (!row) return null;
            const before = { ...row };
            change(row, changes);
            return options?.returnDocument === "after" ? { ...row } : before;
        },
        async updateOne(filter, changes) { return update(this, filter, changes, 1); },
        async updateMany(filter, changes) { return update(this, filter, changes); },
        async deleteOne(filter) { return remove(this, filter, 1); },
        async deleteMany(filter) { return remove(this, filter); },
    });
    return { clear: () => tables.clear() };
}
