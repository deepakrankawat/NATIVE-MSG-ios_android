import fs from 'fs';

const apiKey = "df151f0879ef1bc";
const apiSecret = "79b4d727c9ed3b5";
const baseUrl = "https://portal.lexocrates.com";

const testErpnextFields = async () => {
    console.log("Fetching LPO Job fields metadata...");
    
    const url = new URL(`/api/resource/DocField`, baseUrl);
    url.searchParams.set('limit_page_length', '100');
    url.searchParams.set('filters', '[["parent","=","LPO Job"]]');
    url.searchParams.set('fields', '["fieldname", "fieldtype", "label"]');
    
    try {
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Accept': 'application/json',
                'Authorization': `token ${apiKey}:${apiSecret}`,
            }
        });
        
        console.log("Status:", response.status);
        if (response.ok) {
            const data = await response.json();
            console.log("LPO Job Fields:");
            data.data.forEach(f => console.log(`- ${f.fieldname} (${f.fieldtype}) [Label: ${f.label}]`));
        } else {
            console.log("Error body:", await response.text());
        }
    } catch (e) {
        console.error("Fetch failed:", e.message);
    }
}

testErpnextFields();
