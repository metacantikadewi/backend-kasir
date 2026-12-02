from fastapi import FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime, date

app = FastAPI(
    title="POS Kasir Backend",
    description="API Sistem Point of Sale (POS) Kasir",
    version="1.0.0"
)

# --- KONFIGURASI CORS ---
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- KONEKSI KE FOLDER FRONTEND ---
app.mount("/static", StaticFiles(directory="frontend"), name="static")

@app.get("/", tags=["Frontend"])
def serve_frontend():
    return FileResponse("frontend/index.html")


# ==========================================
# 1. MODEL DATA (PYDANTIC SCHEMAS)
# ==========================================

class ProductCreate(BaseModel):
    name: str = Field(..., min_length=1, examples=["Kopi Susu Gula Aren"])
    price: float = Field(..., gt=0, examples=[18000])
    stock: int = Field(..., ge=0, examples=[50])
    category: Optional[str] = Field(default="Umum", examples=["Minuman"])

class Product(ProductCreate):
    id: int

class CartItem(BaseModel):
    product_id: int
    quantity: int = Field(..., gt=0, examples=[2])

class TransactionCreate(BaseModel):
    items: List[CartItem] = Field(..., min_length=1)
    payment_amount: float = Field(..., gt=0, examples=[50000])
    payment_method: str = Field(default="Cash", examples=["QRIS"])


# ==========================================
# 2. DATABASE SEMENTARA (IN-MEMORY)
# ==========================================

products_db: List[Product] = [
    Product(id=1, name="Kopi Susu Gula Aren", price=18000, stock=50, category="Minuman"),
    Product(id=2, name="Americano", price=15000, stock=40, category="Minuman"),
    Product(id=3, name="Roti Bakar Coklat Keju", price=16000, stock=30, category="Makanan"),
    Product(id=4, name="Kentang Goreng", price=14000, stock=25, category="Snack"),
]
transactions_db = []


# ==========================================
# 3. ENDPOINT PRODUK (CRUD & PENCARIAN)
# ==========================================

@app.get("/api/products", response_model=List[Product], tags=["Produk"])
def get_products(
    search: Optional[str] = Query(None, description="Cari berdasarkan nama produk"),
    category: Optional[str] = Query(None, description="Filter berdasarkan kategori")
):
    results = products_db
    if search:
        results = [p for p in results if search.lower() in p.name.lower()]
    if category:
        results = [p for p in results if p.category and p.category.lower() == category.lower()]
    return results

@app.get("/api/products/{product_id}", response_model=Product, tags=["Produk"])
def get_product_by_id(product_id: int):
    product = next((p for p in products_db if p.id == product_id), None)
    if not product:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    return product

@app.post("/api/products", response_model=Product, status_code=201, tags=["Produk"])
def create_product(product: ProductCreate):
    new_id = max([p.id for p in products_db], default=0) + 1
    new_product = Product(id=new_id, **product.model_dump())
    products_db.append(new_product)
    return new_product

@app.put("/api/products/{product_id}", response_model=Product, tags=["Produk"])
def update_product(product_id: int, updated: ProductCreate):
    for index, item in enumerate(products_db):
        if item.id == product_id:
            products_db[index] = Product(id=product_id, **updated.model_dump())
            return products_db[index]
    raise HTTPException(status_code=404, detail="Produk tidak ditemukan")

@app.delete("/api/products/{product_id}", tags=["Produk"])
def delete_product(product_id: int):
    for index, item in enumerate(products_db):
        if item.id == product_id:
            deleted = products_db.pop(index)
            return {"message": f"Produk '{deleted.name}' berhasil dihapus"}
    raise HTTPException(status_code=404, detail="Produk tidak ditemukan")


# ==========================================
# 4. ENDPOINT TRANSAKSI KASIR
# ==========================================

@app.post("/api/transactions", status_code=201, tags=["Transaksi"])
def create_transaction(trx: TransactionCreate):
    total_price = 0
    purchased_items = []
    items_to_deduct = []

    for item in trx.items:
        product = next((p for p in products_db if p.id == item.product_id), None)
        if not product:
            raise HTTPException(status_code=404, detail=f"Produk ID {item.product_id} tidak ditemukan")
        if product.stock < item.quantity:
            raise HTTPException(
                status_code=400, 
                detail=f"Stok '{product.name}' tidak mencukupi (tersisa: {product.stock})"
            )
        
        subtotal = product.price * item.quantity
        total_price += subtotal
        items_to_deduct.append((product, item.quantity))
        
        purchased_items.append({
            "product_id": product.id,
            "product_name": product.name,
            "qty": item.quantity,
            "price": product.price,
            "subtotal": subtotal
        })

    if trx.payment_amount < total_price:
        raise HTTPException(
            status_code=400, 
            detail=f"Uang pembayaran kurang. Total belanja: Rp{total_price:,.0f}"
        )

    for product, qty in items_to_deduct:
        product.stock -= qty

    trx_id = len(transactions_db) + 1
    date_part = datetime.now().strftime("%Y%m%d")
    invoice_number = f"INV-{date_part}-{trx_id:04d}"
    change = trx.payment_amount - total_price

    record = {
        "id": trx_id,
        "invoice_number": invoice_number,
        "timestamp": datetime.now().isoformat(),
        "items": purchased_items,
        "total_price": total_price,
        "payment_amount": trx.payment_amount,
        "change": change,
        "payment_method": trx.payment_method
    }
    transactions_db.append(record)
    return record

@app.get("/api/transactions", tags=["Transaksi"])
def get_transactions():
    return list(reversed(transactions_db))

@app.get("/api/transactions/{transaction_id}", tags=["Transaksi"])
def get_transaction_detail(transaction_id: int):
    trx = next((t for t in transactions_db if t["id"] == transaction_id), None)
    if not trx:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan")
    return trx


# ==========================================
# 5. ENDPOINT LAPORAN PENJUALAN
# ==========================================

@app.get("/api/reports/daily", tags=["Laporan"])
def get_daily_report():
    today_str = date.today().isoformat()
    today_trx = [t for t in transactions_db if t["timestamp"].startswith(today_str)]
    
    total_revenue = sum(t["total_price"] for t in today_trx)
    total_items_sold = sum(
        item["qty"] for t in today_trx for item in t["items"]
    )

    return {
        "date": today_str,
        "total_transactions": len(today_trx),
        "total_items_sold": total_items_sold,
        "total_revenue": total_revenue
    }