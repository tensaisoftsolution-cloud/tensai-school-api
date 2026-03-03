const StoreItem = require('../models/StoreItem');
const StoreOrder = require('../models/StoreOrder');
const RestockRequest = require('../models/RestockRequest'); 
const User = require('../models/User'); 
const WalletTransaction = require('../models/WalletTransaction');
const Notification = require('../models/Notification'); 

const getStoreItems = async (req, res) => {
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        const items = await StoreItem.find({ schoolId }).sort({ createdAt: -1 });
        res.json(items);
    } catch (error) { res.status(500).json({ message: "Error fetching items" }); }
};

const createStoreItem = async (req, res) => {
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        const { name, nameAr, nameFr, category, price, buyingPrice, stock, billNumber, totalWithoutTva, totalWithTva } = req.body;
        
        let image = null;
        let billPdfUrl = null;
        if (req.files && req.files.length > 0) {
            req.files.forEach(file => {
                if (file.fieldname === 'image') image = file.path.replace(/\\/g, "/");
                if (file.fieldname === 'billPdf') billPdfUrl = file.path.replace(/\\/g, "/");
            });
        }

        const addedStock = Number(stock) || 0;
        const addedWithoutTva = Number(totalWithoutTva) || 0;
        const addedWithTva = Number(totalWithTva) || 0;

        let existingItem = await StoreItem.findOne({ schoolId, name: { $regex: new RegExp("^" + name.trim() + "$", "i") } });

        if (existingItem) {
            existingItem.stock += addedStock;
            existingItem.initialStock = (existingItem.initialStock || existingItem.stock) + addedStock; 
            existingItem.totalWithoutTva = (existingItem.totalWithoutTva || 0) + addedWithoutTva;
            existingItem.totalWithTva = (existingItem.totalWithTva || 0) + addedWithTva;
            
            if (buyingPrice) existingItem.buyingPrice = Number(buyingPrice);
            if (price) existingItem.price = Number(price);
            if (billNumber) existingItem.billNumber = billNumber;
            if (image) existingItem.image = image;
            if (billPdfUrl) existingItem.billPdfUrl = billPdfUrl;

            await existingItem.save();
            return res.status(200).json(existingItem);
        }

        const item = await StoreItem.create({
            schoolId, name, nameAr, nameFr, category, buyingPrice: Number(buyingPrice) || 0, price: Number(price), stock: addedStock, initialStock: addedStock, 
            billNumber, totalWithoutTva: addedWithoutTva, totalWithTva: addedWithTva, image, billPdfUrl
        });
        res.status(201).json(item);
    } catch (error) { res.status(500).json({ message: "Error creating item" }); }
};

const updateStoreItem = async (req, res) => {
    try {
        const oldItem = await StoreItem.findById(req.params.id);
        if (!oldItem) return res.status(404).json({ message: "Item not found" });

        const updateData = { ...req.body };
        if (req.files && req.files.length > 0) {
            req.files.forEach(file => {
                if (file.fieldname === 'image') updateData.image = file.path.replace(/\\/g, "/");
                if (file.fieldname === 'billPdf') updateData.billPdfUrl = file.path.replace(/\\/g, "/");
            });
        }

        if (updateData.stock !== undefined) {
            const stockDiff = Number(updateData.stock) - oldItem.stock;
            if (stockDiff !== 0) updateData.initialStock = (oldItem.initialStock || oldItem.stock) + stockDiff;
        }

        const item = await StoreItem.findByIdAndUpdate(req.params.id, updateData, { new: true });
        res.json(item);
    } catch (error) { res.status(500).json({ message: "Error updating item" }); }
};

const getStoreOrders = async (req, res) => {
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        const orders = await StoreOrder.find({ schoolId }).sort({ createdAt: -1 });
        res.json(orders);
    } catch (error) { res.status(500).json({ message: "Error fetching orders" }); }
};

const deliverOrder = async (req, res) => {
    try {
        const order = await StoreOrder.findById(req.params.id);
        if (!order) return res.status(404).json({ message: "Order not found" });
        
        order.status = 'Delivered';
        order.deliveredBy = req.user._id;
        order.deliveredAt = Date.now();
        await order.save();

        const parent = await User.findById(order.parentId);
        
        if (parent && parent.email) {
            // 1. Notify the Parent (FIXED: type changed to "info")
            await Notification.create({
                schoolId: order.schoolId, 
                title: "📦 Order Delivered / الطلب تم تسليمه",
                message: `The store items for ${order.studentName} have been successfully delivered. / تم تسليم المنتجات الخاصة بالطالب ${order.studentName} بنجاح.`,
                type: "info", 
                targetAudience: "specific",
                targetEmail: parent.email,
                sender: "Store Manager",
                isReadBy: []
            });

            // 2. Notify the Student
            const student = await User.findOne({ 
                schoolId: order.schoolId,
                role: 'student', 
                name: order.studentName, 
                parentEmail: parent.email 
            });

            if (student && student.email) {
                // FIXED: type changed to "info"
                await Notification.create({
                    schoolId: order.schoolId, 
                    title: "📦 Store Items Ready! / منتجاتك جاهزة!",
                    message: `Your store order has been delivered to you by the Stock Manager. Enjoy! / تم تسليم طلب المتجر الخاص بك.`,
                    type: "info", 
                    targetAudience: "specific",
                    targetEmail: student.email,
                    sender: "Store Manager",
                    isReadBy: []
                });
            }
        }

        res.json(order);
    } catch (error) { 
        console.error("Deliver Order Error:", error);
        res.status(500).json({ message: "Error updating order" }); 
    }
};

const placeOrder = async (req, res) => {
    try {
        const { items, totalAmount, studentName, studentClass } = req.body;
        const parentId = req.user._id;
        const schoolId = req.user.schoolId;

        const parent = await User.findById(parentId);
        if (parent.walletBalance < totalAmount) return res.status(400).json({ message: "Insufficient balance." });

        for (let cartItem of items) {
            const dbItem = await StoreItem.findById(cartItem.itemId);
            if (!dbItem || dbItem.stock < cartItem.quantity) return res.status(400).json({ message: `Item out of stock.` });
        }

        parent.walletBalance -= totalAmount;
        await parent.save();

        for (let cartItem of items) {
            await StoreItem.findByIdAndUpdate(cartItem.itemId, { $inc: { stock: -cartItem.quantity } });
        }

        const order = await StoreOrder.create({
            schoolId, parentId, parentName: parent.name, studentName, studentClass, items, totalAmount, status: 'Pending Fulfillment'
        });

        await WalletTransaction.create({
            schoolId, parentId, parentName: parent.name, type: 'Purchase_Deduction', amount: totalAmount, status: 'Completed', notes: `Store purchase for ${studentName}`
        });

        const student = await User.findOne({ 
            schoolId: schoolId,
            role: 'student', 
            name: studentName, 
            parentEmail: parent.email 
        });

        if (student && student.email) {
            await Notification.create({
                schoolId: schoolId,
                title: "🎒 New Store Order!",
                message: `Your parent (${parent.name}) just bought ${items.length} item(s) for you from the school store! Check with the Stock Manager to pick them up.`,
                type: "info",
                targetAudience: "specific",
                targetEmail: student.email,
                sender: "System ERP",
                isReadBy: []
            });
        }

        const stockManagers = await User.find({
            schoolId: schoolId,
            role: { $in: ['stockMan', 'stock_manager', 'Stock Manager'] }
        });

        for (const sm of stockManagers) {
            if (sm.email) {
                await Notification.create({
                    schoolId: schoolId,
                    title: "🚚 New Order Fulfill Request",
                    message: `New Order #${order._id.toString().slice(-6).toUpperCase()} received from ${parent.name} for student ${studentName} (${studentClass}). Please prepare the items for pickup.`,
                    type: "alert",
                    targetAudience: "specific",
                    targetEmail: sm.email,
                    sender: "System ERP",
                    isReadBy: []
                });
            }
        }

        res.status(201).json({ message: "Order placed successfully!", order });
    } catch (error) { 
        console.error("Checkout Error:", error);
        res.status(500).json({ message: "Error processing checkout" }); 
    }
};

const getMyOrders = async (req, res) => {
    try {
        const orders = await StoreOrder.find({ parentId: req.user._id }).sort({ createdAt: -1 });
        res.json(orders);
    } catch (error) { res.status(500).json({ message: "Error fetching orders" }); }
};

const getParentChildren = async (req, res) => {
    try {
        const currentUser = await User.findById(req.user._id);
        const children = await User.find({ 
            schoolId: req.user.schoolId,
            role: 'student',
            parentEmail: currentUser.email 
        }).select('name nameAr studentClass');
        
        res.json(children);
    } catch (error) { res.status(500).json({ message: "Error fetching children" }); }
};

const createRestockRequest = async (req, res) => {
    try {
        const { itemsNeeded, estimatedCost } = req.body;
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        const request = await RestockRequest.create({
            schoolId, requestedBy: req.user._id, requesterName: req.user.name, itemsNeeded, estimatedCost: Number(estimatedCost), status: 'Pending'
        });
        res.status(201).json({ message: "Restock request submitted", request });
    } catch (error) { res.status(500).json({ message: "Failed to submit request" }); }
};

const getRestockRequests = async (req, res) => {
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        const requests = await RestockRequest.find({ schoolId }).sort({ createdAt: -1 });
        res.json(requests);
    } catch (error) { res.status(500).json({ message: "Failed to fetch requests" }); }
};

const getStoreAnalytics = async (req, res) => {
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        const orders = await StoreOrder.find({ schoolId });
        const totalRevenue = orders.reduce((sum, order) => sum + order.totalAmount, 0);
        const requests = await RestockRequest.find({ schoolId });
        const totalRestockExpenses = requests.filter(r => r.status === 'Approved').reduce((sum, req) => sum + req.estimatedCost, 0);
        const items = await StoreItem.find({ schoolId });
        
        let netProfit = 0;
        items.forEach(item => {
            const initialQty = item.initialStock || item.stock;
            const soldQty = initialQty - item.stock;
            const unitProfit = (item.price || 0) - (item.buyingPrice || 0);
            netProfit += (soldQty * unitProfit);
        });

        const inventoryAssetValue = items.reduce((sum, item) => sum + (item.stock * (item.buyingPrice || 0)), 0);
        const expectedFutureRevenue = items.reduce((sum, item) => sum + (item.stock * item.price), 0);

        res.json({ totalRevenue, totalRestockExpenses, netProfit, inventoryAssetValue, expectedFutureRevenue, pendingRequests: requests.filter(r => r.status === 'Pending'), recentOrders: orders.slice(0, 5) });
    } catch (error) { res.status(500).json({ message: "Error fetching analytics" }); }
};

const updateRestockStatus = async (req, res) => {
    try {
        const { status, accountantNotes } = req.body;
        const request = await RestockRequest.findById(req.params.id);
        if (!request) return res.status(404).json({ message: "Request not found" });
        request.status = status;
        request.accountantNotes = accountantNotes;
        request.processedBy = req.user._id;
        request.processedAt = Date.now();
        await request.save();
        res.json(request);
    } catch (error) { res.status(500).json({ message: "Error updating request" }); }
};

module.exports = { 
    getStoreItems, createStoreItem, updateStoreItem, getStoreOrders, deliverOrder, placeOrder, getMyOrders, createRestockRequest, getRestockRequests, getStoreAnalytics, updateRestockStatus, getParentChildren 
};