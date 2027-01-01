/** The API sends UTC times without a timezone marker, which the browser would read as local time. */
export function parseServerDate(value: string | number | Date): Date {
    if (typeof value === 'string' && /T\d{2}:\d{2}/.test(value) && !/(Z|[+-]\d{2}:?\d{2})$/i.test(value)) {
        return new Date(`${value}Z`);
    }
    return new Date(value);
}
