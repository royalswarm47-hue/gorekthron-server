const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3001;

// Connect to database
const db = new Database(path.join(__dirname, 'licenses.db'));

// CORS
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    next();
});

// Check license
app.get('/check', (req, res) => {
    const hwid = (req.query.hwid || '').toUpperCase().trim();
    const clientHwid = req.query.client_hwid || '';
    
    console.log('Check:', hwid, clientHwid);
    
    if (!hwid) {
        return res.send('INVALID');
    }
    
    // Check if it's a license key
    if (hwid.startsWith('GORE-')) {
        const keyRow = db.prepare('SELECT * FROM license_keys WHERE license_key = ?').get(hwid);
        
        if (keyRow) {
            if (keyRow.status === 'active') {
                if (keyRow.bound_hwid && keyRow.bound_hwid !== clientHwid && clientHwid !== 'TEST') {
                    return res.send('HWID_MISMATCH');
                }
                return res.send('ACTIVE|' + (keyRow.expires_at || '2099-12-31'));
            } else if (keyRow.status === 'banned') {
                return res.send('BANNED');
            } else if (keyRow.status === 'expired') {
                return res.send('EXPIRED');
            } else if (keyRow.status === 'unused') {
                // Activate it
                db.prepare('UPDATE license_keys SET status = ?, bound_hwid = ?, bound_at = datetime(?) WHERE license_key = ?').run('active', clientHwid, 'now', hwid);
                return res.send('ACTIVE|' + (keyRow.expires_at || '2099-12-31'));
            }
        }
        return res.send('INVALID');
    }
    
    // Legacy HWID check
    const license = db.prepare('SELECT * FROM licenses WHERE hwid = ?').get(hwid);
    
    if (license) {
        const currentDate = new Date().toISOString().split('T')[0];
        
        if (license.status === 'banned') return res.send('BANNED');
        if (license.status === 'uninstall') return res.send('UNINSTALL');
        if (license.expires && license.expires < currentDate) return res.send('EXPIRED');
        return res.send('VALID');
    }
    
    return res.send('INVALID');
});

// Key generation page
app.get('/generate', (req, res) => {
    // Generate one key
    const key = 'GORE-' + 
        Math.random().toString(36).substring(2, 6).toUpperCase() + '-' +
        Math.random().toString(36).substring(2, 6).toUpperCase() + '-' +
        Math.random().toString(36).substring(2, 6).toUpperCase();
    
    // Insert into database
    const expiry = new Date();
    expiry.setDate(expiry.getDate() + 30); // 30 days
    
    db.prepare('INSERT INTO license_keys (license_key, status, expires_at) VALUES (?, ?, ?)').run(key, 'unused', expiry.toISOString().split('T')[0]);
    
    res.send(`<h1>Новый ключ: ${key}</h1><p>Истекает: ${expiry.toISOString().split('T')[0]}</p><p>Статус: unused</p>`);
});

app.listen(PORT, () => {
    console.log('GoreKthron License Server running on port ' + PORT);
});
