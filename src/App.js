import { useState, useMemo } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import './App.css';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';

function generateAmortizationSchedule(config, customPayments = {}) {
    const schedule = [];
    let balance = config.principal;
    let monthCounter = 1;
    let totalInterestSoFar = 0;

    const period = config.periods[0];
    const n = period.years * 12;
    const r = period.rate / 100 / 12;

    // Fixed monthly payment
    const monthlyPayment = (balance * r) / (1 - Math.pow(1 + r, -n));

    for (let i = 0; i < n; i++) {
        // USE CUSTOM PAYMENT IF AVAILABLE
        const payment = customPayments[monthCounter] ?? monthlyPayment;

        const interestPayment = balance * r;
        let principalPayment = payment - interestPayment;

        // Ensure we don't overpay principal
        if (principalPayment > balance) {
            principalPayment = balance;
        }

        balance -= principalPayment;
        totalInterestSoFar += interestPayment;

        // Fix tiny rounding issue on last payment
        if (i === n - 1) balance = 0;

        schedule.push({
            month: monthCounter,
            payment,
            principal: principalPayment,
            interest: interestPayment,
            cumulativeInterest: totalInterestSoFar,
            balance,
            overridden: customPayments[monthCounter] !== undefined
        });

        monthCounter++;
    }

    return schedule;
}

function App() {
    const downloadPDF = () => {
        const doc = new jsPDF();

        doc.setFontSize(18);
        doc.text("Amortization Schedule", 14, 22);

        const tableColumn = ["Month", "Payment", "Principal", "Interest", "Cumulative Interest", "Balance"];
        const tableRows = [];

        schedule.forEach(row => {
            tableRows.push([
                row.month,
                row.payment.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                row.principal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                row.interest.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                row.cumulativeInterest.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                row.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            ]);
        });

        autoTable(doc, {
            head: [tableColumn],
            body: tableRows,
            startY: 30,
        });

        doc.save("amortization_schedule.pdf");
    };

    const [config, setConfig] = useState({
        principal: 200000,
        periods: [
            { years: 15, rate: 6, paymentType: "principal-interest" }
        ]
    });

    const [showTable, setShowTable] = useState(false);
    const [view, setView] = useState("Monthly");

    const [customPayments, setCustomPayments] = useState({});

    const schedule = useMemo(() => generateAmortizationSchedule(config, customPayments), [config, customPayments]);
    function aggregateByYear(monthlySchedule) {
        const yearly = [];
        let currentYear = 1;
        let yearData = {
            year: currentYear,
            payment: 0,
            principal: 0,
            interest: 0,
            cumulativeInterest: 0,
            balance: 0,
            overridden: false
        };

        monthlySchedule.forEach((row, idx) => {
            yearData.payment += row.payment;
            yearData.principal += row.principal;
            yearData.interest += row.interest;
            yearData.cumulativeInterest = row.cumulativeInterest;
            yearData.balance = row.balance;

            if ((idx + 1) % 12 === 0 || idx === monthlySchedule.length - 1) {
                yearly.push({ ...yearData });
                currentYear++;
                yearData = {
                    year: currentYear,
                    payment: 0,
                    principal: 0,
                    interest: 0,
                    cumulativeInterest: 0,
                    balance: 0,
                    overridden: false
                };
            }
        });

        return yearly;
    }
    const displaySchedule = view === "Monthly" ? schedule : aggregateByYear(schedule);

    const totalPayments = schedule.reduce((sum, row) => sum + row.payment, 0);
    const totalInterest = schedule.reduce((sum, row) => sum + row.interest, 0);

    const updatePeriod = (index, field, value) => {
        const updatedPeriods = [...config.periods];
        updatedPeriods[index][field] = field === "paymentType" ? value : parseFloat(value);
        setConfig({ ...config, periods: updatedPeriods });
    };

    const addPeriod = () => {
        setConfig({
            ...config,
            periods: [...config.periods, { years: 1, rate: 5, paymentType: "principal-interest" }]
        });
    };

    const removePeriod = (index) => {
        const updated = config.periods.filter((_, i) => i !== index);
        setConfig({ ...config, periods: updated });
    };

    const handlePaymentChange = (month, value) => {
        const amount = parseFloat(value);
        setCustomPayments(prev => {
            const updated = { ...prev };
            if (!isNaN(amount) && amount > 0) {
                updated[month] = amount;
            } else {
                delete updated[month];
            }
            return updated;
        });
    };

    const downloadCSV = () => {
        let csv = "Month,Payment,Principal,Interest,Cumulative Interest,Balance\n";
        schedule.forEach(row => {
            csv += `${row.month},` +
                `${row.payment.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })},` +
                `${row.principal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })},` +
                `${row.interest.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })},` +
                `${row.cumulativeInterest.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })},` +
                `${row.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n`;
        });

        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", "amortization_schedule.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };


    return (
        <div className="min-h-screen bg-[#003366] relative" style={{ minHeight: "100vh", backgroundColor: "#003366" }}>
            <img
                src="/firstsecuritybank.png"
                alt="First Security Bank"
                className="absolute top-0 left-0 h-[300px] w-auto z-20" />

            <img
                src="/fedkc.png"
                alt="fedkc"
                className="absolute top-0 right-0 h-[350px] w-auto z-20"
            />
            <div className="fixed top-0 left-0 w-full h-full pointer-events-none z-0 animate-rain">
                {Array.from({ length: 20 }).map((_, i) => (
                    <div
                        key={i}
                        className="absolute"
                        style={{
                            top: `${Math.random() * 100}%`,
                            left: `${Math.random() * 100}%`,
                            width: '200px',       // bigger size (48px = 12 tailwind units)
                            height: '200px',
                            backgroundImage: "url('/dollar.png')",
                            backgroundRepeat: 'no-repeat',
                            backgroundPosition: 'center',
                            backgroundSize: 'contain',  // ensures full image fits
                            animationDelay: `${-1 * Math.random() * 10}s`,
                            animationDuration: `${5 + Math.random() * 5}s`,
                        }}
                    ></div>
                ))}
            </div>

            <div className="relative z-10 max-w-5xl mx-auto p-6 text-white">
                <div className="flex justify-center mb-10">
                    <div className="bg-white bg-opacity-10 backdrop-blur-md border border-white border-opacity-20 rounded-xl px-8 py-6 shadow-lg max-w-3xl w-full">
                        <div className="text-5xl">💵</div>
                        <h1 className="text-5xl font-extrabold text-center text-white tracking-wide">
                            Bray's Amortization Calculator
                        </h1>
                        <h2 className="text-4xl font-bold mt-4 text-center text-green-300 animate-fadePulse drop-shadow-lg">
                            Inspired by Haylie Calicott at First Security Bank & Trust
                        </h2>
                    </div>
                </div>
                <div style={{ marginBottom: "20px" }}>
                <label>
                    Principal:
                    <input
                        type="number"
                        value={config.principal}
                        onChange={e => setConfig({ ...config, principal: parseFloat(e.target.value) })}
                        className="border rounded-lg px-3 py-2 w-28 ml-2 focus:outline-none focus:ring-2 focus:ring-blue-400 text-black"
                    />
                </label>

                <h3>Loan Periods</h3>
                {config.periods.map((p, idx) => (
                    <div key={idx} style={{ marginBottom: "10px" }}>
                        <label>
                            Years:
                            <input
                                type="number"
                                value={p.years}
                                onChange={e => updatePeriod(idx, "years", e.target.value)}
                                className="border rounded-lg px-3 py-2 w-28 ml-2 focus:outline-none focus:ring-2 focus:ring-blue-400 text-black"
                            />
                        </label>
                        <label style={{ marginLeft: "10px" }}>
                            Rate (%):
                            <input
                                type="number"
                                value={p.rate}
                                onChange={e => updatePeriod(idx, "rate", e.target.value)}
                                className="border rounded-lg px-3 py-2 w-28 ml-2 focus:outline-none focus:ring-2 focus:ring-blue-400 text-black"
                            />
                        </label>
                        <label style={{ marginLeft: "10px" }}>
                            Payment Type:
                            <select
                                value={p.paymentType}
                                onChange={e => updatePeriod(idx, "paymentType", e.target.value)}
                                className="border rounded-lg px-3 py-2 w-28 ml-2 focus:outline-none focus:ring-2 focus:ring-blue-400 text-black"
                            >
                            <option value="interest-only">Interest Only</option>
                                <option value="principal-interest">Principal & Interest</option>
                                <option value="principal-only">Principal Only</option>
                            </select>
                        </label>
                        <button
                            onClick={() => removePeriod(idx)}
                            className="ml-3 bg-red-600 text-white px-3 py-1 rounded hover:bg-red-700 transition"
                        >
                            ❌ Remove
                        </button>
                    </div>
                ))}
                <button
                    onClick={addPeriod}
                    className="bg-blue-600 text-white px-4 py-2 rounded-lg shadow hover:bg-blue-700 transition"
                >
                    ➕ Add Period
                </button>
            </div>
                <div className="mb-6 flex justify-center">
                    <button
                        onClick={() => setView("Monthly")}
                        className={`px-4 py-2 rounded-l ${view === "Monthly" ? "bg-blue-600 text-white" : "bg-gray-200 text-black"}`}
                    >
                        Monthly
                    </button>
                    <button
                        onClick={() => setView("Yearly")}
                        className={`px-4 py-2 rounded-r ${view === "Yearly" ? "bg-blue-600 text-white" : "bg-gray-200 text-black"}`}
                    >
                        Yearly
                    </button>
                </div>
                <h3 className="text-2xl font-semibold mb-4">Balance Over Time</h3>
            <div className="bg-white shadow rounded-lg p-4 mb-8">
                <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={displaySchedule}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey={view === "Monthly" ? "month" : "year"} />
                        <YAxis />
                        <Tooltip
                            formatter={(value) =>
                                `$${parseFloat(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            }
                        />
                        <Line type="monotone" dataKey="balance" stroke="#8884d8" dot={false} name="Balance" />
                        <Line type="monotone" dataKey="cumulativeInterest" stroke="#82ca9d" dot={false} name="Cumulative Interest" />
                    </LineChart>
                </ResponsiveContainer>
            </div>

            <button onClick={downloadCSV} style={{ margin: "20px 0" }}>
                📥 Download CSV
            </button>
                <button
                    onClick={downloadPDF}
                    className="ml-4 bg-green-600 text-white px-4 py-2 rounded-lg shadow hover:bg-green-700 transition"
                >
                    📄 Download PDF
                </button>

                <h3
                onClick={() => setShowTable(!showTable)}
                className="text-2xl font-semibold mt-8 mb-4 cursor-pointer flex items-center justify-between bg-blue-800 px-4 py-2 rounded text-white"
            >
                Amortization Table
                <span>{showTable ? '▴' : '▾'}</span>
            </h3>
                {showTable && (
                    <div className="border rounded shadow overflow-x-auto">
                        <div className="max-h-[400px] overflow-y-auto">
                            <table className="min-w-full border-collapse text-white">
                                <thead>
                                <tr className="bg-blue-800">
                                    <th className="sticky top-0 bg-blue-800 border border-white px-4 py-2 text-left">Month/Year</th>
                                    <th className="sticky top-0 bg-blue-800 border border-white px-4 py-2 text-left">Payment</th>
                                    <th className="sticky top-0 bg-blue-800 border border-white px-4 py-2 text-left">Principal</th>
                                    <th className="sticky top-0 bg-blue-800 border border-white px-4 py-2 text-left">Interest</th>
                                    <th className="sticky top-0 bg-blue-800 border border-white px-4 py-2 text-left">Cumulative Interest</th>
                                    <th className="sticky top-0 bg-blue-800 border border-white px-4 py-2 text-left">Balance</th>
                                </tr>
                                </thead>
                                <tbody>
                                    {displaySchedule.map(row => (
                                        <tr key={row.month ?? row.year}>
                                            <td className="border border-white px-4 py-2">
                                                {view === "Monthly"
                                                    ? row.month
                                                    : `Year ${row.year}`
                                                }
                                            </td>
                                            <td className="border border-white px-4 py-2">
                                                {view === "Monthly" ? (
                                                    <input
                                                        type="number"
                                                        value={customPayments[row.month] ?? row.payment.toFixed(2)}
                                                        onChange={(e) => handlePaymentChange(row.month, e.target.value)}
                                                        className="border rounded px-2 py-1 w-20 focus:outline-none focus:ring-2 focus:ring-blue-400 text-black"
                                                    />
                                                ) : (
                                                    `$${row.payment.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                                )}
                                            </td>
                                            <td className="border border-white px-4 py-2">
                                                ${row.principal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </td>
                                            <td className="border border-white px-4 py-2">
                                                ${row.interest.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </td>
                                            <td className="border border-white px-4 py-2">
                                                ${row.cumulativeInterest.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </td>
                                            <td className="border border-white px-4 py-2">
                                                ${row.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </td>
                                        </tr>
                                    ))}
                            </tbody>


                        </table>
                        </div>
                    </div>
                )}

                <h3 className="text-2xl font-semibold mt-8 mb-4">Totals</h3>
            <div className="flex flex-col sm:flex-row gap-4">
                <div className="bg-green-100 text-green-800 px-6 py-4 rounded-lg shadow flex-1">
                    <div className="text-lg font-medium">Total Payments</div>
                    <div className="text-2xl font-bold">
                        ${totalPayments.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                </div>
                <div className="bg-blue-100 text-blue-800 px-6 py-4 rounded-lg shadow flex-1">
                    <div className="text-lg font-medium">Total Interest Paid</div>
                    <div className="text-2xl font-bold">
                        ${totalInterest.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                </div>
                </div>
            </div>
        </div>
    );
}

export default App;
